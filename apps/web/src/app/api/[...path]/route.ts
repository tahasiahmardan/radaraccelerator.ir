import type { NextRequest } from 'next/server';

/**
 * Same-origin proxy to the API. The browser only ever talks to the web origin, so the session
 * cookie stays first-party (SameSite=Lax). API_URL is read at runtime, so one image works in
 * every environment.
 */
const FORWARD_REQUEST = ['content-type', 'cookie', 'origin', 'user-agent', 'accept', 'accept-language', 'range'];
const FORWARD_RESPONSE = ['content-type', 'set-cookie', 'retry-after', 'cache-control', 'content-disposition', 'content-length', 'x-content-type-options', 'content-security-policy', 'content-range', 'accept-ranges', 'location'];

async function proxy(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const target = new URL(`${process.env.API_URL ?? 'http://localhost:4000'}/${path.map(encodeURIComponent).join('/')}`);
  target.search = req.nextUrl.search;

  const headers = new Headers();
  for (const h of FORWARD_REQUEST) {
    const v = req.headers.get(h);
    if (v) headers.set(h, v);
  }
  // Don't forward credentials to unrelated API routes.
  if (path.join('/') === 'v1/content/articles' && req.headers.has('authorization')) {
    headers.set('authorization', req.headers.get('authorization')!);
  }
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) headers.set('x-forwarded-for', fwd);

  let res: Response;
  try {
    res = await fetch(target, {
      method: req.method,
      headers,
      body: req.method === 'GET' || req.method === 'HEAD' ? undefined : await req.arrayBuffer(),
      redirect: 'manual',
      cache: 'no-store',
    });
  } catch {
    return Response.json({ statusCode: 502, message: 'سرویس در دسترس نیست. چند لحظه بعد دوباره تلاش کنید.' }, { status: 502 });
  }

  const out = new Headers();
  for (const h of FORWARD_RESPONSE) {
    if (h === 'set-cookie') for (const c of res.headers.getSetCookie()) out.append('set-cookie', c);
    else {
      const v = res.headers.get(h);
      if (v) out.set(h, v);
    }
  }
  return new Response(res.body, { status: res.status, headers: out });
}

export { proxy as GET, proxy as POST, proxy as PATCH, proxy as PUT, proxy as DELETE };
