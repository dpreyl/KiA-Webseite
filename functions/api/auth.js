import {
  configuredOrigin,
  errorResponse,
  hasOAuthCredentials,
  stateCookie,
} from '../_lib/oauth.js';

function createState() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function createPkceVerifier() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function createCodeChallenge(verifier) {
  const digest = new Uint8Array(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)),
  );
  return btoa(String.fromCharCode(...digest))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export async function onRequestGet({ request, env }) {
  const origin = configuredOrigin(env);

  if (!origin || new URL(request.url).origin !== origin || !hasOAuthCredentials(env)) {
    return errorResponse('Die GitHub-Anmeldung ist nicht konfiguriert.', 503);
  }

  const requestUrl = new URL(request.url);
  if (requestUrl.searchParams.get('provider') !== 'github') {
    return errorResponse('Nicht unterstützter Anmeldedienst.');
  }

  const requestedScope = requestUrl.searchParams.get('scope');
  const scope = requestedScope === 'public_repo' ? 'public_repo' : 'repo';
  const state = createState();
  const verifier = createPkceVerifier();
  const challenge = await createCodeChallenge(verifier);
  const authorizeUrl = new URL('https://github.com/login/oauth/authorize');
  authorizeUrl.searchParams.set('client_id', env.GITHUB_OAUTH_CLIENT_ID);
  authorizeUrl.searchParams.set('redirect_uri', `${origin}/api/auth/callback`);
  authorizeUrl.searchParams.set('scope', scope);
  authorizeUrl.searchParams.set('state', state);
  authorizeUrl.searchParams.set('code_challenge', challenge);
  authorizeUrl.searchParams.set('code_challenge_method', 'S256');

  return new Response(null, {
    status: 302,
    headers: {
      'Cache-Control': 'no-store',
      Location: authorizeUrl.toString(),
      'Referrer-Policy': 'no-referrer',
      'Set-Cookie': stateCookie(`${state}.${verifier}`, origin),
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
