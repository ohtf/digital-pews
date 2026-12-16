# SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
# SPDX-License-Identifier: LGPL-3.0-or-later

import os
import re
import shutil
import unittest
from contextlib import ExitStack, contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright


class StaticFiles(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


@contextmanager
def serve_site():
    # Serve only the built public artifact, never the repository root.
    handler = partial(StaticFiles, directory=str(Path('_site').resolve()))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f'http://127.0.0.1:{server.server_port}'
        finally:
            server.shutdown()
            thread.join()


VIEWPORTS = [(1440, 900), (920, 844), (390, 844)]
CHART_TIME = re.compile(r'(\d{2} [A-Za-z]{3} \d{2}:\d{2}): PEWS ')


class BrowserTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        cls.site = stack.enter_context(serve_site())
        playwright = stack.enter_context(sync_playwright())
        executable = os.environ.get('CHROMIUM_PATH') or shutil.which('chromium')
        cls.browser = playwright.chromium.launch(executable_path=executable)
        stack.callback(cls.browser.close)


class PlaybackTest(BrowserTest):
    def test_inpatient(self):
        self.check_demo('demo.html', 'scenarios.js', 'SCENARIOS',
                        '1-4y-deterioration', 'npews-chart')

    def test_ed(self):
        self.check_demo('ed-demo.html', 'ed-scenarios.js', 'ED_SCENARIOS',
                        'ed-5-12y-asthma', 'ed-pews-chart')

    def check_demo(self, demo, module, export, scenario, element):
        for width, height in VIEWPORTS:
            with self.subTest(width=width):
                context = self.browser.new_context(
                    viewport={'width': width, 'height': height}, device_scale_factor=1,
                    locale='en-GB', timezone_id='UTC', reduced_motion='reduce', color_scheme='light',
                )
                try:
                    page = context.new_page()
                    page.set_default_timeout(5000)
                    page.goto(f'{self.site}/{demo}#{scenario}')
                    self.check_playback(page, module, export, scenario, element)
                finally:
                    context.close()

    def check_playback(self, page, module, export, scenario, element):
        # Read the synthetic fixture independently of the range input, chart and
        # playback math. The cases have unequal observation intervals.
        stamps, times, chart_times = page.evaluate('''async ({ module, exportName, scenario }) => {
            const catalogue = (await import(new URL(module, location.href)))[exportName];
            const stamps = catalogue.find(entry => entry.id === scenario).observations.map(o => o.timestamp);
            const date = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short' });
            const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });
            const dates = stamps.map(stamp => new Date(stamp));
            return [stamps, dates.map(Number), dates.map(d => `${date.format(d)} ${time.format(d)}`)];
        }''', {'module': module, 'exportName': export, 'scenario': scenario})
        positions = [(time - times[0]) / (times[-1] - times[0]) for time in times]
        last = len(stamps) - 1
        slider = page.get_by_role('slider', name='Simulated current observation', exact=True)
        readout = page.locator('#playback-readout')
        chart = page.locator(element)
        pews_row = chart.locator('#canvas-pews')

        def check_selection(index, action):
            label = f'Observation {index + 1} of {len(stamps)}'
            expect(readout, f'{action}: visible playback readout').to_contain_text(label)
            expect(slider, f'{action}: spoken playback position').to_have_attribute(
                'aria-valuetext', re.compile(rf'^{label},'),
            )
            self.assertEqual(
                chart.evaluate('el => el.data.observations.map(o => o.timestamp)'),
                stamps[:index + 1], f'{action}: chart input must be the observation prefix',
            )
            # The PEWS Canvas row exposes the times of the observations it draws.
            # Both default windows contain the entire chosen synthetic scenario.
            expect(pews_row, f'{action}: chart has rendered the selected observation').to_have_attribute(
                'aria-label', re.compile(re.escape(chart_times[index]) + r': PEWS '),
            )
            self.assertEqual(
                CHART_TIME.findall(pews_row.get_attribute('aria-label')),
                chart_times[:index + 1], f'{action}: rendered PEWS row must show only the prefix',
            )

        def thumb():
            return slider.evaluate('el => el.valueAsNumber')

        def check_snap(index, action):
            self.assertAlmostEqual(thumb(), positions[index], places=6, msg=f'{action}: thumb snap')

        check_selection(last, 'initial load')
        check_snap(last, 'initial load')
        page.evaluate('document.fonts.ready')
        track = slider.bounding_box()
        self.assertIsNotNone(track, 'playback track must be visible')
        # Chromium limits the 18px native thumb's centre to the inside of the track.
        half_thumb = 9
        travel = track['width'] - 2 * half_thumb
        self.assertGreater(travel, 0)
        left, y = track['x'] + half_thumb, track['y'] + track['height'] / 2
        pointer_tolerance = 2 / travel  # CSS/device-pixel rounding at dpr 1

        def check_track(action):
            current = slider.bounding_box()
            self.assertIsNotNone(current, f'{action}: playback track disappeared')
            for axis, initial in track.items():
                self.assertAlmostEqual(current[axis], initial, delta=0.5, msg=f'{action}: track {axis} moved')

        # Finish between observations (not at a tie or a stop), then release.
        before, after = max(zip(positions[1:-2], positions[2:-1]), key=lambda pair: pair[1] - pair[0])
        release_at = before + 0.35 * (after - before)
        page.mouse.move(left + travel, y)
        page.mouse.down()
        previous = 1
        visited = set()
        for fractions, direction in (
            ([i / 20 for i in range(19, 0, -1)], -1),
            ([0.05 + (release_at - 0.05) * i / 4 for i in range(1, 5)], 1),
        ):
            for fraction in fractions:
                action = f'drag at {fraction:.3f}'
                page.mouse.move(left + travel * fraction, y)
                value = thumb()
                self.assertGreater((value - previous) * direction, 0, f'{action}: thumb reversed or stalled')
                self.assertAlmostEqual(value, fraction, delta=pointer_tolerance, msg=f'{action}: thumb left pointer')
                nearest = min(range(len(positions)), key=lambda i: abs(positions[i] - value))
                check_selection(nearest, action)
                check_track(action)
                previous = value
                visited.add(nearest)
        self.assertGreaterEqual(len(visited), 4, 'drag must preview several observations')
        self.assertGreater(abs(previous - positions[nearest]), pointer_tolerance, 'release must start off a stop')
        page.mouse.up()
        check_snap(nearest, 'mouse release')
        check_selection(nearest, 'mouse release')
        check_track('mouse release')

        # The mouse drag focused the range. Use actual key events and verify each
        # move in observation order, including the first and last boundaries.
        expect(slider).to_be_focused()
        steps = [('Home', 0), ('ArrowLeft', 0), ('ArrowRight', 1), ('ArrowUp', 2),
                 ('ArrowDown', 1), ('ArrowLeft', 0), ('End', last), ('ArrowUp', last),
                 ('ArrowLeft', last - 1), ('Home', 0)]
        for key, index in steps:
            page.keyboard.press(key)
            check_snap(index, key)
            check_selection(index, key)


if __name__ == '__main__':
    unittest.main(verbosity=2)
