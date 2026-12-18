// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

// Oracle's shared R4 provider sandbox. The OAuth client ID is public. Keep
// the registration tied to its Pages callback and the exact sandbox tenant.
const oracle = {
  issuer: 'https://fhir-ehr-code.cerner.com/r4/ec2458f2-1e24-41c8-b71b-0e701af7583d',
  clientId: '7f274152-fab2-45ac-b140-75ad296dfb1c',
  redirectUri: 'https://ohtf.github.io/digital-pews/smart/index.html',
};

// A single admission snapshot: read the launch patient, read or find the
// encounter and retrieve its observations. No user identity or refresh token.
export const SCOPE = 'launch patient/Patient.r patient/Encounter.rs patient/Observation.rs';

export function registration(url) {
  const issuer = url.searchParams.get('iss');
  if (url.searchParams.getAll('iss').length !== 1 || !issuer ||
      url.searchParams.getAll('launch').length !== 1 || !url.searchParams.get('launch')?.trim() ||
      url.searchParams.has('fhirServiceUrl')) return null;

  const redirectUri = new URL('index.html', url).href;
  const settings = { scope: SCOPE, redirectUri, completeInTarget: true };
  if (url.origin === 'http://localhost:9000' && issuer === 'http://localhost:4013/v/r4/fhir') {
    // This exact, loopback-only legacy simulator omits S256 discovery. The SDK's
    // unsafeV1 mode still sends a challenge; the simulator may not enforce it.
    return { ...settings, clientId: 'example-npews-smart-app', pkceMode: 'unsafeV1' };
  }
  if (redirectUri !== oracle.redirectUri || issuer !== oracle.issuer) return null;
  return { ...settings, clientId: oracle.clientId, pkceMode: 'required' };
}
