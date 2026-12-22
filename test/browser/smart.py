# SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
# SPDX-License-Identifier: LGPL-3.0-or-later

"""Run only against our local, synthetic Compose sandbox, after s/build-site."""

import hashlib
import re
import unittest

from playwright.sync_api import expect
from playback import BrowserTest


def canvases(chart):
    pixels = chart.locator('canvas').evaluate_all('els => els.map(el => [el.id, el.toDataURL()])')
    return {key: hashlib.sha256(data.encode()).hexdigest() for key, data in pixels}


class SmartTest(BrowserTest):
    def setUp(self):
        self.context = self.browser.new_context(timezone_id='Europe/London', locale='en-GB',
                                                viewport={'width': 1440, 'height': 900})
        self.addCleanup(self.context.close)
        self.context.set_default_timeout(15000)
        self.page = self.context.new_page()

    def launch(self, patient_id='patient-birthday-crossing'):
        # Use the installed launcher, OAuth redirect, SDK and local HAPI server.
        self.page.goto('http://localhost:4000/')
        url = self.page.locator('a.launch').first.get_attribute('href')
        self.assertTrue(url.startswith('http://localhost:4013/'))
        self.assertIn('patient=patient-birthday-crossing', url)
        url = url.replace('patient-birthday-crossing', patient_id)
        self.page.goto(url)
        expect(self.page.locator('#launch-url')).to_have_value('http://localhost:9000/launch.html')
        expect(self.page.locator('#patient')).to_have_value(patient_id)
        with self.context.expect_page() as popup:
            self.page.locator('#ehr-launch-url').click()
        self.ehr = popup.value
        frame = self.ehr.frame_locator('iframe').first
        # No user identity scope: the local launcher goes straight to the encounter.
        frame.locator('tr').filter(has_text='in-progress').click()
        smart = frame.locator('npews-chart')
        expect(smart.locator('#canvas-pews')).to_be_visible(timeout=15000)
        return smart

    def test_infant_launch(self):
        smart = self.launch('patient-0-11m-febrile-convulsion')
        identity = self.ehr.locator('.patient').filter(has_text='Zara Okafor')
        expect(identity).to_contain_text('DOB: 2025-06-18')
        expect(identity).not_to_contain_text('age:')
        expect(smart.locator('.patient-header__meta')).to_contain_text('DOB: 18 Jun 2025')
        expect(smart.locator('.patient-header__meta')).to_contain_text('Age at last observation: 9 months (19 Mar 2026)')
        expect(smart.locator('.toolbar__chart-identifier')).to_have_text('0-11m')
        self.assertEqual(smart.evaluate('el => el.data.observations.length'), 20)
        self.assertEqual(smart.evaluate('el => el.data.observations[7].oxygenDelivery'),
                         {'value': 0.5, 'unit': 'L/min'})
        expect(smart.locator('#canvas-pews')).to_have_attribute('aria-label', re.compile('18 Mar 07:00: PEWS 2;'))
        distress = smart.get_by_role('slider', name='Respiratory Distress observation')
        distress.press('Home')
        expect(distress).to_have_attribute('aria-valuetext', '18 Mar 02:00: Moderate, 1 of 20')
        distress.press('End')
        expect(smart.locator('#tip-respiratoryDistress')).to_have_text('19 Mar 02:00: None')
        oxygen = smart.locator('#canvas-oxygenDelivery')
        oxygen.press('Home')
        for _ in range(7):
            oxygen.press('ArrowRight')
        expect(smart.locator('#tip-oxygenDelivery')).to_have_text('18 Mar 07:00: NP: 0.5 L/min (oxygen score 1)')
        oxygen.press('ArrowRight')
        expect(oxygen).to_have_attribute('aria-valuetext', '18 Mar 08:00: Room air, 9 of 20')

    def test_paginated_admission(self):
        # HAPI returns 243 resources for this case, with a root-relative cursor
        # after the first 200. Check the last round, not just the first page.
        smart = self.launch('patient-5-12y-deterioration')
        expect(smart.locator('.patient-header__name')).to_have_text('Alex Thompson')
        self.assertEqual(smart.evaluate('el => el.data.observations.length'), 26)
        self.assertEqual(smart.evaluate('el => Date.parse(el.data.observations.at(-1).timestamp)'),
                         self.page.evaluate("Date.parse('2025-01-10T23:00:00Z')"))

    def test_default_launch_matches_direct_embed(self):
        smart = self.launch()
        self.assertEqual(smart.evaluate('el => el.data.observations.length'), 9)

        # Supply the same space, typeface and data directly to the built component.
        direct_page = self.context.new_page()
        direct_page.goto(f'{self.site}/chart/example.html')
        direct = direct_page.locator('npews-chart')
        direct.evaluate('''async (el, style) => {
            const { SCENARIOS } = await import('/scenarios.js');
            el.style.width = style.width;
            el.style.setProperty('--font', style.font);
            el.data = SCENARIOS.find(s => s.id === 'birthday-crossing');
        }''', smart.evaluate('''el => ({width: getComputedStyle(el).width,
                                      font: getComputedStyle(el).getPropertyValue('--font')})'''))
        for chart in (direct, smart):
            expect(chart.locator('.patient-header__name')).to_have_text('Sam Rivera')
            expect(chart.locator('.toolbar__chart-identifier')).to_have_text('1-4y → 5-12y')
            expect(chart.locator('.sticky-footer__score')).to_have_text('0')
            expect(chart.locator('.escalation-banner')).to_contain_text('No escalation indicated')
        expected = canvases(direct)
        self.assertIn('canvas-pews', expected)
        self.assertEqual(canvases(smart), expected)

    def test_failed_session_keeps_diagnostics_out_of_the_chart(self):
        # The error path uses a synthetic SDK response and no real OAuth state.
        self.page.add_init_script('''window.FHIR = {oauth2: {
            ready: async () => { throw new Error('synthetic-private-diagnostic') }
        }}''')
        self.page.route('https://cdn.jsdelivr.net/**', lambda route: route.abort())
        logs = []
        self.page.on('console', lambda msg: logs.append(msg.text))
        self.page.goto('http://localhost:9000/index.html?state=synthetic&code=synthetic')
        expect(self.page.locator('.chart-status--error')).to_contain_text('Check the source record')
        expect(self.page.locator('canvas')).to_have_count(0)
        self.assertNotIn('synthetic-private-diagnostic', self.page.locator('body').inner_text() + ''.join(logs))


if __name__ == '__main__':
    unittest.main(verbosity=2)
