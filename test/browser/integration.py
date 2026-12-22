# SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
# SPDX-License-Identifier: LGPL-3.0-or-later

import re
import unittest
from pathlib import Path

from playwright.sync_api import expect
from playback import BrowserTest


class EmbedTest(BrowserTest):
    def setUp(self):
        self.page = self.browser.new_page(viewport={'width': 1440, 'height': 900}, timezone_id='UTC')
        self.addCleanup(self.page.close)
        self.page.set_default_timeout(5000)

    def host(self, body):
        # A consumer with its own styles and IDs, not a page from either demo.
        html = '''<!doctype html><title>Host record</title>
            <style>body { --band-yellow: red; margin: 13px }
            .sticky-footer, .patient-header, canvas { display: none !important }
            #left { width: 850px; --font: monospace } #right { width: 390px }</style>
            <body data-layout="host"><div id="chart-grid">Host grid</div>'''
        self.page.route('**/host.html', lambda route: route.fulfill(content_type='text/html', body=html + body))
        self.page.goto(f'{self.site}/host.html')

    def test_readme_example(self):
        snippet = re.search(r'```html\n(.+?)\n```', Path('README.md').read_text(), re.S).group(1)
        self.host(snippet)
        expect(self.page.locator('.patient-header__name')).to_have_text('Alex Example')
        expect(self.page.locator('#canvas-pews')).to_be_visible()
        expect(self.page.locator('.sticky-footer__score')).to_have_text('0')
        expect(self.page).to_have_title('Host record')

    def test_age_at_observation_uses_calendar_dob_west_of_utc(self):
        page = self.browser.new_page(timezone_id='America/New_York')
        self.addCleanup(page.close)
        page.goto(f'{self.site}/chart/example.html')
        chart = page.locator('npews-chart')
        chart.evaluate('''async el => {
            const { SCENARIOS } = await import('/scenarios.js');
            const { patient, observations } = SCENARIOS.find(s => s.id === '0-11m-febrile-convulsion');
            el.data = {patient, observations: [{...observations[0], timestamp: '2026-03-17T23:59:59'}]};
        }''')
        header = chart.locator('.patient-header__meta')
        expect(header).to_contain_text('DOB: 18 Jun 2025')
        expect(header).to_contain_text('Age at last observation: 8 months (17 Mar 2026)')
        chart.evaluate('''el => {
            const { patient, observations } = el.data;
            el.data = {patient, observations: [...observations, {...observations[0], timestamp: '2026-03-18T00:00:00'}]};
        }''')
        expect(header).to_contain_text('Age at last observation: 9 months (18 Mar 2026)')
        chart.get_by_role('link', name='1h', exact=True).click()
        expect(header).to_contain_text('Age at last observation: 9 months (18 Mar 2026)')

    def test_distress_scale_and_trend_breaks(self):
        self.page.goto(f'{self.site}/chart/example.html')
        chart = self.page.locator('npews-chart')
        chart.evaluate('''async el => {
            const { SCENARIOS } = await import('/scenarios.js');
            const { patient, observations } = SCENARIOS.find(s => s.id === '0-11m-febrile-convulsion');
            const base = observations.at(-1);
            const rows = ['severe', 'moderate', null, 'mild', 'none'].map((respiratoryDistress, i) => {
                const {oxygenDevice, oxygenDelivery} = observations[[0, 1, 3, 4, 8][i]];
                return {...base, id: `round-${i}`, timestamp: observations[[0, 1, 2, 3, 6][i]].timestamp,
                    respiratoryDistress, heartRate: 165, oxygenDevice, oxygenDelivery};
            });
            Object.assign(rows[2], {respiratoryRate: null, respiratoryDistress_skipReason: 'procedure'});
            el.options = {initialTimeWindow: 4, showValues: false};
            el.data = {patient, observations: rows};
        }''')
        distress = chart.get_by_role('slider', name='Respiratory Distress observation')
        expect(distress).to_have_attribute('aria-valuemax', '5')
        # Sample real pixels. Derive the plot edges from the pink band, then
        # check the known 0, 30, 60, 120 and 240 minute positions independently.
        result = chart.evaluate('''el => {
            const pixels = name => {
                const c = el.shadowRoot.getElementById('canvas-' + name);
                const {data} = c.getContext('2d').getImageData(0, 0, c.width, c.height);
                return (x, y) => {
                    const start = 4 * (y * c.width + Math.round(x));
                    return Array.from(data.slice(start, start + 4));
                };
            };
            const canvas = el.shadowRoot.getElementById('canvas-respiratoryDistress');
            const distress = pixels('respiratoryDistress');
            const pink = Array.from({length: canvas.width}, (_, x) => x)
                .filter(x => distress(x, 2).join() === '249,203,215,255');
            const start = pink[0] - 1, end = pink.at(-1) + 1;
            const x = fraction => start + fraction * (end - start);
            const ink = ([r, g, b, a]) => a > 100 && Math.max(r, g, b) < 65;
            const centres = [1, 3, 5, 7].map(n => n * canvas.height / 8);
            const lines = name => {
                const sample = pixels(name);
                const height = el.shadowRoot.getElementById('canvas-' + name).height;
                const plotHeight = name === 'oxygenDelivery' ? height - 24 : height;
                return [1, 3, 6, 12].map(n => Array.from({length: plotHeight}, (_, y) => y)
                    .some(y => ink(sample(x(n / 16), y))));
            };
            const oxygen = pixels('oxygenDelivery');
            const deviceY = el.shadowRoot.getElementById('canvas-oxygenDelivery').height - 4;
            // 1 L/min is one interval below 2 L/min; 40% lies between
            // 30% and 50%. Check the chart marks as well as the device boxes.
            const row = i => 10 + 13 * i;
            return {
                bands: centres.map(y => distress(x(0.07), y)),
                dots: [0, 1/8, 1/4, 1/2, 1].map(t => centres.map(y => ink(distress(x(t), y)))),
                rate: lines('respiratoryRate'), oxygen: lines('oxygenDelivery'),
                flowCross: ink(oxygen(x(1/8) - 3, row(8) + 3)) && !ink(oxygen(x(1/8), row(8) + 3)),
                percentDot: ink(oxygen(x(1/4), row(6))) && ink(oxygen(x(1/4), row(6) + 2)),
                devices: [0, 1/8, 1/4, 1/2, 1].map(t => oxygen(x(t) + 4, deviceY)),
                lastScore: pixels('pews')(end + 5, 5)
            };
        }''')
        self.assertEqual(result['bands'], [[249, 203, 215, 255], [252, 200, 142, 255],
                                           [255, 248, 174, 255], [255, 255, 255, 255]])
        self.assertEqual(result['dots'], [[row == chosen for row in range(4)] for chosen in (0, 1, None, 2, 3)])
        self.assertEqual(result['rate'], [True, False, False, True])  # skipped reading
        self.assertEqual(result['oxygen'], [True, False, True, False])  # L/min, %, room air
        self.assertTrue(result['flowCross'])
        self.assertTrue(result['percentDot'])
        pink, orange, yellow, white = result['bands']
        self.assertEqual(result['devices'], [yellow, yellow, orange, yellow, white])
        self.assertEqual(result['lastScore'], [29, 112, 184, 255])  # Low; last box has width
        distress.press('Home')
        distress.press('ArrowRight')
        distress.press('ArrowRight')
        expect(distress).to_have_attribute('aria-valuetext', '18 Mar 03:00: Skipped (procedure), 3 of 5')
        expect(distress).to_have_accessible_description('18 Mar 03:00: Skipped (procedure)')
        expect(chart.locator('#tip-respiratoryDistress')).to_have_text('18 Mar 03:00: Skipped (procedure)')
        distress.press('End')
        expect(distress).to_have_attribute('aria-valuetext', '18 Mar 06:00: None, 5 of 5')
        # The same oxygen quantity can have a different device score.
        chart.evaluate('''el => {
            const {patient, observations} = el.data;
            el.data = {patient, observations: [{...observations[2], oxygenDevice: 'HF'}]};
        }''')
        oxygen = chart.locator('#canvas-oxygenDelivery')
        expect(oxygen).to_have_accessible_description('18 Mar 03:00: HF: 40 % (oxygen score 4)')
        self.assertEqual(oxygen.evaluate('''c => {
            const line = c.getContext('2d').getImageData(0, c.height - 4, c.width, 1).data;
            const i = line.findIndex((v, i) => i % 4 === 0 && v === 249);
            return Array.from(line.slice(i, i + 4));
        }'''), pink)

    def test_zoomed_timeline_keeps_the_last_reading_and_dismisses_hover(self):
        self.page.goto(f'{self.site}/chart/example.html')
        chart = self.page.locator('npews-chart')
        chart.evaluate('''async el => {
            const { SCENARIOS } = await import('/scenarios.js');
            el.style.width = '390px';
            el.style.zoom = '1.25';
            el.data = SCENARIOS.find(s => s.id === '0-11m-febrile-convulsion');
        }''')
        row = chart.locator('#canvas-respiratoryDistress')
        tip = chart.locator('#tip-respiratoryDistress')
        expect(row).to_have_accessible_description('19 Mar 02:00: None')
        # The final observation must sit on the right edge of the band even
        # if the browser rounds the maximum horizontal scroll to a fraction.
        fraction = row.evaluate('''c => {
            const ctx = c.getContext('2d');
            const band = ctx.getImageData(0, 2, c.width, 1).data;
            const x = Math.floor(band.findLastIndex((v, i) => i % 4 === 0 && v === 249) / 4);
            const pixel = ctx.getImageData(x, c.height * 7 / 8, 1, 1).data;
            return pixel[0] < 40 && pixel[3] === 255 ? x / c.width : 0;
        }''')
        self.assertGreater(fraction, 0.5)
        row.scroll_into_view_if_needed()
        box = row.bounding_box()
        self.page.mouse.move(box['x'] + box['width'] * fraction, box['y'] + box['height'] * 7 / 8)
        expect(tip).to_be_visible()
        expect(tip).to_have_text('19 Mar 02:00: None')
        tip.hover()
        expect(tip).to_be_visible()
        self.page.keyboard.press('Escape')
        expect(tip).to_be_hidden()

    def test_dense_timeline_touch_keyboard_and_windows(self):
        page = self.browser.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                                     has_touch=True, timezone_id='Europe/London', locale='en-GB')
        self.addCleanup(page.close)
        page.goto(f'{self.site}/chart/example.html')
        chart = page.locator('npews-chart')
        chart.evaluate('''async el => {
            const { SCENARIOS } = await import('/scenarios.js');
            el.data = SCENARIOS.find(s => s.id === '0-11m-febrile-convulsion');
        }''')
        earlier = chart.get_by_role('button', name='Earlier')
        later = chart.get_by_role('button', name='Later')
        row = chart.get_by_role('slider', name='Respiratory Distress observation')
        tip = chart.locator('#tip-respiratoryDistress')
        expect(earlier).to_be_enabled()
        expect(later).to_be_disabled()
        self.assertTrue(page.evaluate('document.documentElement.scrollWidth <= innerWidth'))
        self.assertTrue(row.evaluate('c => c.width === 2 * c.offsetWidth && c.width < 2 * innerWidth'))
        earlier.click()
        expect(later).to_be_enabled()
        later.click()
        expect(later).to_be_disabled()
        row.press('Home')
        expect(earlier).to_be_disabled()
        expect(tip).to_have_text('18 Mar 02:00: Moderate')
        expect(tip).to_be_in_viewport(ratio=1)
        row.press('ArrowRight')
        expect(row).to_have_attribute('aria-valuetext', '18 Mar 02:30: Mild, 2 of 20')
        row.press('Tab')
        saturation = chart.locator('#canvas-oxygenSaturation')
        expect(saturation).to_be_focused()
        expect(saturation).to_have_attribute('aria-valuetext', '18 Mar 02:30: 95 %, 2 of 20')
        row.press('End')
        expect(later).to_be_disabled()
        expect(tip).to_have_text('19 Mar 02:00: None')
        expect(tip).to_be_in_viewport(ratio=1)
        row.press('Escape')
        expect(tip).to_be_hidden()
        # Tap the final dot using its rendered position at double pixel density.
        box = row.bounding_box()
        x = row.evaluate('''c => {
            const line = c.getContext('2d').getImageData(0, c.height * 7 / 8, c.width, 1).data;
            for (let i = c.width - 1; i >= 0; --i)
                if (line[4*i+3] > 200 && line[4*i] < 40) return i / 2;
        }''')
        page.touchscreen.tap(box['x'] + x, box['y'] + box['height'] * 7 / 8)
        expect(tip).to_be_visible()
        expect(tip).to_have_text('19 Mar 02:00: None')
        chart.locator('#chart-grid').evaluate('grid => grid.scrollLeft = 0')
        expect(earlier).to_be_disabled()
        expect(tip).to_be_hidden()
        for window, count in [('1h', 1), ('2h', 2), ('4h', 3), ('8h', 5), ('12h', 7),
                              ('24h', 20), ('3d', 20), ('1w', 20)]:
            chart.get_by_role('link', name=window, exact=True).press('Enter')
            expect(row).to_have_attribute('aria-valuemax', str(count))
            expect(row).to_have_attribute('aria-valuetext', f'19 Mar 02:00: None, {count} of {count}')
            expect(chart.locator('.sticky-footer__score')).to_have_text('0')
            expect(chart.locator('.escalation-banner__level')).to_have_text('Normal')
        # The first recorded round is six days into the week. Avoid paging
        # the user into a blank chart when there is no earlier reading.
        row.press('Home')
        expect(earlier).to_be_disabled()
        expect(later).to_be_enabled()
        expect(tip).to_have_text('18 Mar 02:00: Moderate')

    def test_properties_set_before_registration_and_cleanup(self):
        self.host('<npews-chart></npews-chart><npews-chart></npews-chart>')
        self.page.evaluate('''async () => {
            const { SCENARIOS } = await import('./scenarios.js');
            const [first, second] = document.querySelectorAll('npews-chart');
            first.data = SCENARIOS[0];
            second.patient = SCENARIOS[2].patient;
            second.observations = SCENARIOS[2].observations;
            second.options = {showDemographics: false};
            await import('./chart/npews-chart.js');
        }''')
        first, second = self.page.locator('npews-chart').all()
        expect(first.locator('.patient-header__name')).to_have_text('Alex Thompson')
        expect(second.locator('#canvas-pews')).to_be_visible()
        expect(second.locator('.patient-header')).to_be_hidden()
        first.evaluate('el => el.data = null')
        expect(first.locator('canvas')).to_have_count(0)
        second.evaluate('el => el.options = {showDemographics: true}')
        expect(second.locator('.patient-header__name')).to_have_text('Jamie Osei')
        expect(second.locator('.patient-header')).to_be_visible()

    def test_independent_charts_and_reconnection(self):
        self.host('')
        page = self.page
        page.evaluate('''async () => {
            await import('./chart/npews-chart.js');
            await import('./chart/ed-pews-chart.js');
            const { SCENARIOS } = await import('./scenarios.js');
            const { ED_SCENARIOS } = await import('./ed-scenarios.js');
            const left = document.createElement('npews-chart');
            left.id = 'left';
            left.data = {patient: {...SCENARIOS[0].patient, ward: '<em>Ward</em>'}, observations: SCENARIOS[0].observations};
            const right = document.createElement('ed-pews-chart');
            right.id = 'right';
            document.body.append(left, right);
            right.options = {initialLayout: 'portrait', initialTimeWindow: 4, showValues: false};
            right.data = ED_SCENARIOS[1];
        }''')
        left, right = page.locator('#left'), page.locator('#right')
        expect(left.locator('.patient-header__name')).to_have_text('Alex Thompson')
        expect(right.locator('.patient-header__name')).to_have_text('Isla Novak')
        expect(left.locator('.patient-header__meta')).to_contain_text('<em>Ward</em>')
        expect(left.locator('.app-layout')).to_have_attribute('data-layout', 'landscape')
        expect(right.locator('.app-layout')).to_have_attribute('data-layout', 'portrait')
        expect(right.locator('.ed-identity__phase')).to_have_text('Ongoing observations')
        ed_row = right.get_by_role('slider', name='Respiratory Distress observation')
        ed_row.press('Home')
        expect(ed_row).to_have_attribute('aria-valuetext', '20 Nov 02:10: Moderate, 1 of 5')
        ed_row.press('End')
        expect(ed_row).to_have_attribute('aria-valuetext', '20 Nov 05:00: Severe, 5 of 5')
        expect(right.locator('#canvas-edPhase')).to_have_attribute('aria-valuetext', re.compile('Ongoing observations'))
        ed_row.press('Escape')
        expect(left.locator('.ed-identity')).to_have_count(0)
        expect(left.locator('.patient-header')).to_have_css('font-family', 'monospace')
        expect(left.locator('#canvas-pews')).to_be_visible()
        self.assertEqual(left.locator('#canvas-pews').evaluate(
            "el => getComputedStyle(el).getPropertyValue('--band-yellow').trim()"), '#fff8ae')
        self.assertEqual(page.evaluate("document.getElementById('chart-grid').textContent"), 'Host grid')
        expect(page.locator('body')).to_have_css('margin-top', '13px')
        expect(page.locator('body')).to_have_attribute('data-layout', 'host')
        expect(page).to_have_title('Host record')

        # Fail even if a sibling redraws the same pixels during these updates.
        right.evaluate('''el => {
            window.redraws = 0;
            new MutationObserver(() => window.redraws++).observe(el.shadowRoot,
                {subtree:true, childList:true, attributes:true, characterData:true});
        }''')
        left.get_by_role('link', name='2h', exact=True).click()
        left.evaluate("el => el.style.width = '380px'")
        expect(left.locator('.app-layout')).to_have_attribute('data-layout', 'mobile')
        left.evaluate('''async el => {
            const { SCENARIOS } = await import('./scenarios.js');
            el.data = SCENARIOS[2];
        }''')
        expect(left.locator('.patient-header__name')).to_have_text('Jamie Osei')
        for _ in range(2):
            left.evaluate('el => {el.remove(); document.body.prepend(el)}')
            expect(left.locator('[aria-current=true]')).to_have_text('2h')
            left.get_by_role('link', name='8h', exact=True).press('Enter')
            expect(left.locator('[aria-current=true]')).to_have_text('8h')
            left.get_by_role('link', name='2h', exact=True).click()
        expect(right.locator('[aria-current=true]')).to_have_text('4h')
        self.assertEqual(page.evaluate('window.redraws'), 0)

        for chart in (left, right):
            chart.evaluate('el => {el.saved = el.data; el.data = {observations: []}}')
            expect(chart.locator('[role=alert]')).to_contain_text('No PEWS score')
            expect(chart.locator('canvas')).to_have_count(0)
            chart.evaluate('el => {el.data = el.saved; el.data = null}')
            expect(chart.locator('[role=alert], canvas, .patient-header')).to_have_count(0)
            expect(page).to_have_title('Host record')
            chart.evaluate('el => el.data = el.saved')
            expect(chart.locator('#canvas-pews')).to_be_visible()

    def test_required_stylesheet_failure_and_retry(self):
        self.page.route('**/chart/styles.css', lambda route: route.abort(), times=1)
        self.page.goto(f'{self.site}/chart/example.html')
        chart = self.page.locator('npews-chart')
        expect(chart.locator('[role=alert]')).to_contain_text('stylesheet unavailable')
        expect(chart.locator('canvas')).to_have_count(0)
        chart.evaluate('el => el.data = el.data')
        expect(chart.locator('#canvas-pews')).to_be_visible()

    def test_demo_themes(self):
        self.page.goto(f'{self.site}/demo.html')
        chart = self.page.locator('npews-chart')
        for name, colour in [('Slate', '#191919'), ('Midnight', '#262a2e'), ('NHS', '#003087')]:
            self.page.get_by_role('radio', name=name).check()
            tokens = chart.locator('#canvas-pews').evaluate('''el =>
                ['--section-label-bg', '--band-pink', '--esc-high'].map(key =>
                    getComputedStyle(el).getPropertyValue(key).trim())''')
            self.assertEqual(tokens, [colour, '#f9cbd7', '#f47738'])


if __name__ == '__main__':
    unittest.main(verbosity=2)
