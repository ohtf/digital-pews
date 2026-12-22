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
