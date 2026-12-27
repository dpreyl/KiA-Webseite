const STATE_COOKIE = 'kia_oauth_state';

export function configuredOrigin(env) {
  if (!env.SITE_URL) {
    return null;
  }

  try {
    const url = new URL(env.SITE_URL);
    const isLocalHttp =
      url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1');

    if (
      (url.protocol !== 'https:' && !isLocalHttp) ||
      url.pathname !== '/' ||
      url.search ||
      url.hash
    ) {
      return null;
    }

    return url.origin;
  } catch {
    return null;
  }
}

export function hasOAuthCredentials(env) {
  return Boolean(env.GITHUB_OAUTH_CLIENT_ID && env.GITHUB_OAUTH_CLIENT_SECRET);
}

export function stateCookie(transaction, origin) {
  const secure = origin.startsWith('https:') ? '; Secure' : '';
  return `${STATE_COOKIE}=${transaction}; Max-Age=600; Path=/api/auth/callback; HttpOnly; SameSite=Lax${secure}`;
}

export function readStateCookie(request) {
  const cookieHeader = request.headers.get('Cookie') || '';
  const value = cookieHeader
    .split(';')
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(`${STATE_COOKIE}=`));

  return value ? value.slice(STATE_COOKIE.length + 1) : null;
}

export function clearStateCookie(origin) {
  const secure = origin.startsWith('https:') ? '; Secure' : '';
  return `${STATE_COOKIE}=; Max-Age=0; Path=/api/auth/callback; HttpOnly; SameSite=Lax${secure}`;
}

export function popupResponse(result, cookie) {
  const nonceBytes = crypto.getRandomValues(new Uint8Array(16));
  const nonce = Array.from(nonceBytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  const authPayload = { token: result.token };
  if (result.refresh_token) {
    authPayload.refresh_token = result.refresh_token;
  }
  const message =
    result.token !== undefined
      ? `authorization:github:success:${JSON.stringify(authPayload)}`
      : `authorization:github:error:${JSON.stringify({ message: result.error })}`;
  const scriptMessage = JSON.stringify(message);
  const html = `<!doctype html>
<html lang="de">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>GitHub-Anmeldung</title>
  </head>
  <body>
    <p>Die Anmeldung ist abgeschlossen. Dieses Fenster kann geschlossen werden.</p>
    <script nonce="${nonce}">
      (() => {
        const opener = window.opener;
        const origin = window.location.origin;
        if (!opener) return;

        const onHandshake = (event) => {
          if (
            event.source !== opener ||
            event.origin !== origin ||
            event.data !== 'authorizing:github'
          ) return;

          window.removeEventListener('message', onHandshake);
          opener.postMessage(${scriptMessage}, origin);
          window.setTimeout(() => window.close(), 100);
        };

        window.addEventListener('message', onHandshake);
        opener.postMessage('authorizing:github', origin);
      })();
    </script>
  </body>
</html>`;
  const headers = new Headers({
    'Cache-Control': 'no-store',
    'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; base-uri 'none'; frame-ancestors 'none'`,
    'Content-Type': 'text/html; charset=utf-8',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
  });

  if (cookie) {
    headers.set('Set-Cookie', cookie);
  }

  return new Response(html, { headers });
}

export function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'Content-Type': 'application/json; charset=utf-8',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export function errorResponse(message, status = 400) {
  return new Response(message, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'Content-Type': 'text/plain; charset=utf-8',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
