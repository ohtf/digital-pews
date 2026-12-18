# SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
# SPDX-License-Identifier: LGPL-3.0-or-later

"""Test the built Pages app and real SDK with an intercepted synthetic HTTPS issuer."""

import base64
import hashlib
import unittest
from pathlib import Path
from urllib.parse import parse_qs, urlencode, urlsplit

from playwright.sync_api import expect
from playback import BrowserTest


APP = 'https://pews.example/digital-pews/'
ISSUER = 'https://ehr.example/r4'
CALLBACK = APP + 'smart/index.html'
LAUNCH = APP + 'smart/launch.html?iss=' + ISSUER + '&launch=synthetic'


class PagesLaunchTest(BrowserTest):
    def setUp(self):
        self.page = self.browser.new_page()
        self.addCleanup(self.page.close)
        self.page.set_default_timeout(8000)
        self.page.route(APP + '**', self.site_file)
        self.page.route('https://ehr.example/**', self.ehr)
        self.methods = ['S256']
        self.authorisation = None
        self.exchange = None
        self.discovery = 0

    def site_file(self, route):
        relative = urlsplit(route.request.url).path.removeprefix('/digital-pews/')
        file = Path('_site') / relative
        if relative == 'smart/registration.js':
            # Substitute only the public settings in the intercepted response.
            source = file.read_text().splitlines()
            source = [f"const oracle = {{ issuer: '{ISSUER}', clientId: 'synthetic' }};"
                      if line.startswith('const oracle = ') else line for line in source]
            route.fulfill(body='\n'.join(source), content_type='text/javascript')
        else:
            route.fulfill(path=file)

    def ehr(self, route):
        request = route.request
        url = urlsplit(request.url)
        headers = {'Access-Control-Allow-Origin': 'https://pews.example'}
        if url.path == '/r4/.well-known/smart-configuration':
            self.discovery += 1
            route.fulfill(headers=headers, json={
                'authorization_endpoint': ISSUER + '/authorize', 'token_endpoint': ISSUER + '/token',
                'code_challenge_methods_supported': self.methods,
            })
        elif url.path == '/r4/authorize':
            self.authorisation = parse_qs(url.query)
            query = urlencode({'code': 'synthetic', 'state': self.authorisation['state'][0]})
            route.fulfill(status=302, headers={'Location': CALLBACK + '?' + query})
        elif url.path == '/r4/token' and request.method == 'POST':
            self.exchange = parse_qs(request.post_data)
            # No token or FHIR data needed to verify the exchange and safe failure.
            route.fulfill(status=400, headers=headers, json={'error': 'invalid_grant'})
        else:
            route.abort()

    def test_s256_exchange_uses_project_redirect_and_read_only_permissions(self):
        self.page.goto(LAUNCH)
        expect(self.page.locator('.chart-status--error')).to_be_visible(timeout=10000)
        auth = self.authorisation
        self.assertEqual(auth['redirect_uri'], [CALLBACK])
        self.assertEqual(auth['aud'], [ISSUER])
        self.assertEqual(auth['launch'], ['synthetic'])
        self.assertEqual(set(auth['scope'][0].split()),
                         {'launch', 'patient/Patient.r', 'patient/Encounter.rs', 'patient/Observation.rs'})
        self.assertEqual(auth['code_challenge_method'], ['S256'])
        self.assertEqual(self.exchange['redirect_uri'], [CALLBACK])
        self.assertNotIn('client_secret', self.exchange)
        digest = hashlib.sha256(self.exchange['code_verifier'][0].encode()).digest()
        self.assertEqual(auth['code_challenge'], [base64.urlsafe_b64encode(digest).decode().rstrip('=')])
        expect(self.page.locator('canvas')).to_have_count(0)

    def test_missing_s256_is_not_downgraded(self):
        self.methods = []
        self.page.goto(LAUNCH)
        expect(self.page.locator('#launch-status')).to_contain_text('S256 PKCE')
        self.assertIsNone(self.authorisation)

    def test_unregistered_issuer_and_bare_visits(self):
        self.page.goto(LAUNCH.replace(ISSUER, ISSUER + '-other'))
        expect(self.page.locator('#launch-status')).to_contain_text('Launch unavailable')
        self.assertEqual(self.discovery, 0)
        self.page.goto(APP + 'smart/launch.html')
        expect(self.page.locator('#launch-status')).to_contain_text('Launch Digital PEWS')
        self.page.goto(CALLBACK)
        self.assertTrue(self.page.evaluate("!!customElements.get('npews-chart')"))
        expect(self.page.locator('#chart-status')).to_contain_text('redirect page')
        expect(self.page.locator('canvas')).to_have_count(0)


if __name__ == '__main__':
    unittest.main(verbosity=2)
