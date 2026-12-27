import {
  clearStateCookie,
  configuredOrigin,
  errorResponse,
  hasOAuthCredentials,
  popupResponse,
  readStateCookie,
} from '../../_lib/oauth.js';

export async function onRequestGet({ request, env }) {
  const origin = configuredOrigin(env);
  const requestUrl = new URL(request.url);

  if (!origin || requestUrl.origin !== origin || !hasOAuthCredentials(env)) {
    return errorResponse('Die GitHub-Anmeldung ist nicht konfiguriert.', 503);
  }

  const cookie = clearStateCookie(origin);
  const returnedState = requestUrl.searchParams.get('state');
  const transaction = readStateCookie(request) || '';
  const [expectedState, codeVerifier, extra] = transaction.split('.');
  if (
    !returnedState ||
    !expectedState ||
    !codeVerifier ||
    extra !== undefined ||
    !/^[a-f0-9]{64}$/.test(expectedState) ||
    !/^[a-f0-9]{64}$/.test(codeVerifier) ||
    returnedState !== expectedState
  ) {
    return popupResponse(
      { error: 'Die Anmeldung ist abgelaufen. Bitte erneut versuchen.' },
      cookie,
    );
  }

  if (requestUrl.searchParams.has('error')) {
    return popupResponse({ error: 'GitHub hat die Anmeldung abgebrochen.' }, cookie);
  }

  const code = requestUrl.searchParams.get('code');
  if (!code || code.length > 512) {
    return popupResponse({ error: 'Die GitHub-Anmeldung ist fehlgeschlagen.' }, cookie);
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
        code,
        code_verifier: codeVerifier,
        redirect_uri: `${origin}/api/auth/callback`,
      }),
    });
  } catch {
    return popupResponse({ error: 'GitHub ist vorübergehend nicht erreichbar.' }, cookie);
  }

  if (!tokenResponse.ok) {
    return popupResponse({ error: 'Die GitHub-Anmeldung ist fehlgeschlagen.' }, cookie);
  }

  let tokenData;
  try {
    tokenData = await tokenResponse.json();
  } catch {
    return popupResponse({ error: 'Die GitHub-Anmeldung ist fehlgeschlagen.' }, cookie);
  }

  if (
    typeof tokenData?.access_token !== 'string' ||
    !/^[A-Za-z0-9._-]{20,512}$/.test(tokenData.access_token)
  ) {
    return popupResponse({ error: 'Die GitHub-Anmeldung ist fehlgeschlagen.' }, cookie);
  }

  const result = { token: tokenData.access_token };
  if (tokenData.refresh_token) {
    if (
      typeof tokenData.refresh_token !== 'string' ||
      !/^[A-Za-z0-9._-]{20,512}$/.test(tokenData.refresh_token)
    ) {
      return popupResponse({ error: 'Die GitHub-Anmeldung ist fehlgeschlagen.' }, cookie);
    }
    result.refresh_token = tokenData.refresh_token;
  }

  return popupResponse(result, cookie);
}
