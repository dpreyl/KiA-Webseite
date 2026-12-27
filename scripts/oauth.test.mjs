import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { afterEach, test } from 'node:test';
import { onRequestGet as startOAuth } from '../functions/api/auth.js';
import { onRequestGet as finishOAuth } from '../functions/api/auth/callback.js';
import { onRequestPost as refreshOAuth } from '../functions/api/auth/refresh.js';

const env = {
  GITHUB_OAUTH_CLIENT_ID: 'public-client-id',
  GITHUB_OAUTH_CLIENT_SECRET: 'server-only-secret',
  SITE_URL: 'https://cms.example.test',
};

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test('starts a GitHub authorization with scoped state and a secure cookie', async () => {
  const response = await startOAuth({
    request: new Request('https://cms.example.test/api/auth?provider=github&scope=repo'),
    env,
  });
  const redirect = new URL(response.headers.get('Location'));
  const cookie = response.headers.get('Set-Cookie');
  const cookieValue = cookie.split(';', 1)[0].slice('kia_oauth_state='.length);
  const [cookieState, codeVerifier] = cookieValue.split('.');

  assert.equal(response.status, 302);
  assert.equal(redirect.origin, 'https://github.com');
  assert.equal(redirect.pathname, '/login/oauth/authorize');
  assert.equal(redirect.searchParams.get('client_id'), env.GITHUB_OAUTH_CLIENT_ID);
  assert.equal(
    redirect.searchParams.get('redirect_uri'),
    'https://cms.example.test/api/auth/callback',
  );
  assert.equal(redirect.searchParams.get('scope'), 'repo');
  assert.match(redirect.searchParams.get('state'), /^[a-f0-9]{64}$/);
  assert.equal(redirect.searchParams.get('state'), cookieState);
  assert.match(codeVerifier, /^[a-f0-9]{64}$/);
  assert.equal(redirect.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(
    redirect.searchParams.get('code_challenge'),
    createHash('sha256').update(codeVerifier).digest('base64url'),
  );
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /Path=\/api\/auth\/callback/);
});

test('returns the exchanged token only through the authenticated popup handshake', async () => {
  const startResponse = await startOAuth({
    request: new Request('https://cms.example.test/api/auth?provider=github&scope=repo'),
    env,
  });
  const redirect = new URL(startResponse.headers.get('Location'));
  const state = redirect.searchParams.get('state');
  const cookie = startResponse.headers.get('Set-Cookie').split(';', 1)[0];
  const codeVerifier = cookie.slice('kia_oauth_state='.length).split('.')[1];
  let exchangeBody;

  globalThis.fetch = async (url, options) => {
    assert.equal(url, 'https://github.com/login/oauth/access_token');
    exchangeBody = JSON.parse(options.body);
    return new Response(
      JSON.stringify({
        access_token: `gho_${'a'.repeat(40)}`,
        refresh_token: `ghr_${'r'.repeat(40)}`,
        expires_in: 7776000,
        refresh_token_expires_in: 15811200,
      }),
      { headers: { 'Content-Type': 'application/json' } },
    );
  };

  const response = await finishOAuth({
    request: new Request(
      `https://cms.example.test/api/auth/callback?code=temporary-code&state=${state}`,
      { headers: { Cookie: cookie } },
    ),
    env,
  });
  const html = await response.text();

  assert.equal(response.status, 200);
  assert.equal(exchangeBody.client_id, env.GITHUB_OAUTH_CLIENT_ID);
  assert.equal(exchangeBody.client_secret, env.GITHUB_OAUTH_CLIENT_SECRET);
  assert.equal(exchangeBody.code, 'temporary-code');
  assert.equal(exchangeBody.code_verifier, codeVerifier);
  assert.equal(exchangeBody.redirect_uri, 'https://cms.example.test/api/auth/callback');
  assert.match(html, /authorization:github:success/);
  assert.match(html, /refresh_token/);
  assert.match(html, /nonce=/);
  assert.doesNotMatch(html, /server-only-secret/);
  assert.match(response.headers.get('Set-Cookie'), /Max-Age=0/);
  assert.match(response.headers.get('Content-Security-Policy'), /script-src 'nonce-/);
});

test('does not exchange a code when the OAuth state does not match', async () => {
  globalThis.fetch = async () => {
    throw new Error('The token endpoint must not be called.');
  };

  const response = await finishOAuth({
    request: new Request(
      'https://cms.example.test/api/auth/callback?code=temporary-code&state=wrong-state',
      {
        headers: {
          Cookie: 'kia_oauth_state=expected-state',
        },
      },
    ),
    env,
  });
  const html = await response.text();

  assert.equal(response.status, 200);
  assert.match(html, /authorization:github:error/);
  assert.match(html, /Die Anmeldung ist abgelaufen/);
});

test('refreshes expiring GitHub access tokens and rotates the refresh token', async () => {
  const refreshToken = `ghr_${'r'.repeat(40)}`;
  let exchangeBody;

  globalThis.fetch = async (url, options) => {
    assert.equal(url, 'https://github.com/login/oauth/access_token');
    exchangeBody = JSON.parse(options.body);
    return new Response(
      JSON.stringify({
        access_token: `gho_${'a'.repeat(40)}`,
        refresh_token: `ghr_${'n'.repeat(40)}`,
      }),
      { headers: { 'Content-Type': 'application/json' } },
    );
  };

  const response = await refreshOAuth({
    request: new Request(
      'https://cms.example.test/api/auth/refresh?provider=github&site_id=cms.example.test',
      {
        method: 'POST',
        headers: {
          Origin: env.SITE_URL,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({ refresh_token: refreshToken }),
      },
    ),
    env,
  });
  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(exchangeBody.client_id, env.GITHUB_OAUTH_CLIENT_ID);
  assert.equal(exchangeBody.client_secret, env.GITHUB_OAUTH_CLIENT_SECRET);
  assert.equal(exchangeBody.grant_type, 'refresh_token');
  assert.equal(exchangeBody.refresh_token, refreshToken);
  assert.deepEqual(data, {
    token: `gho_${'a'.repeat(40)}`,
    refresh_token: `ghr_${'n'.repeat(40)}`,
  });
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
});

test('rejects requests for another origin or provider', async () => {
  const wrongOrigin = await startOAuth({
    request: new Request('https://attacker.example/api/auth?provider=github&scope=repo'),
    env,
  });
  const wrongProvider = await startOAuth({
    request: new Request('https://cms.example.test/api/auth?provider=gitlab&scope=repo'),
    env,
  });

  assert.equal(wrongOrigin.status, 503);
  assert.equal(wrongProvider.status, 400);
});

test('rejects token refresh requests from another origin', async () => {
  globalThis.fetch = async () => {
    throw new Error('The token endpoint must not be called.');
  };

  const response = await refreshOAuth({
    request: new Request(
      'https://cms.example.test/api/auth/refresh?provider=github&site_id=cms.example.test',
      {
        method: 'POST',
        headers: {
          Origin: 'https://attacker.example',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({ refresh_token: `ghr_${'r'.repeat(40)}` }),
      },
    ),
    env,
  });

  assert.equal(response.status, 403);
});
