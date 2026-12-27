import { configuredOrigin, hasOAuthCredentials, jsonResponse } from '../../_lib/oauth.js';

const TOKEN_PATTERN = /^[A-Za-z0-9._-]{20,512}$/;

export async function onRequestPost({ request, env }) {
  const origin = configuredOrigin(env);
  const requestUrl = new URL(request.url);

  if (!origin || requestUrl.origin !== origin || !hasOAuthCredentials(env)) {
    return jsonResponse({ error: 'Die GitHub-Anmeldung ist nicht konfiguriert.' }, 503);
  }
  if (request.headers.get('Origin') !== origin) {
    return jsonResponse({ error: 'Nicht erlaubter Ursprung.' }, 403);
  }
  if (requestUrl.searchParams.get('provider') !== 'github') {
    return jsonResponse({ error: 'Nicht unterstützter Anmeldedienst.' }, 400);
  }
  if (
    !request.headers
      .get('Content-Type')
      ?.toLowerCase()
      .startsWith('application/x-www-form-urlencoded')
  ) {
    return jsonResponse({ error: 'Ungültige Anfrage.' }, 415);
  }

  const contentLength = Number(request.headers.get('Content-Length') || 0);
  if (contentLength > 2048) {
    return jsonResponse({ error: 'Ungültige Anfrage.' }, 413);
  }

  const body = await request.text();
  if (body.length > 2048) {
    return jsonResponse({ error: 'Ungültige Anfrage.' }, 413);
  }

  const refreshToken = new URLSearchParams(body).get('refresh_token');
  if (!refreshToken || !TOKEN_PATTERN.test(refreshToken)) {
    return jsonResponse({ error: 'Ungültiges Aktualisierungstoken.' }, 400);
  }

  let tokenResponse;
  try {
    tokenResponse = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'User-Agent': 'Kirche-im-Aufbruch-Redaktion',
      },
      body: JSON.stringify({
        client_id: env.GITHUB_OAUTH_CLIENT_ID,
        client_secret: env.GITHUB_OAUTH_CLIENT_SECRET,
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
      }),
    });
  } catch {
    return jsonResponse({ error: 'GitHub ist vorübergehend nicht erreichbar.' }, 502);
  }

  if (!tokenResponse.ok) {
    return jsonResponse({ error: 'Das GitHub-Aktualisierungstoken wurde abgelehnt.' }, 401);
  }

  let tokenData;
  try {
    tokenData = await tokenResponse.json();
  } catch {
    return jsonResponse({ error: 'Die GitHub-Anmeldung konnte nicht erneuert werden.' }, 502);
  }

  if (
    typeof tokenData?.access_token !== 'string' ||
    !TOKEN_PATTERN.test(tokenData.access_token) ||
    typeof tokenData.refresh_token !== 'string' ||
    !TOKEN_PATTERN.test(tokenData.refresh_token)
  ) {
    return jsonResponse({ error: 'Die GitHub-Anmeldung konnte nicht erneuert werden.' }, 502);
  }

  return jsonResponse({
    token: tokenData.access_token,
    refresh_token: tokenData.refresh_token,
  });
}
