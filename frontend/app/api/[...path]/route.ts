const gateway = process.env.API_GATEWAY_URL || 'http://localhost:8080';

async function proxy(req: Request, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  const incoming = new URL(req.url);
  const target = `${gateway}/api/${path.join('/')}${incoming.search}`;
  const headers = new Headers();
  const cookie = req.headers.get('cookie');
  if (cookie) headers.set('cookie', cookie);
  const contentType = req.headers.get('content-type');
  if (contentType) headers.set('content-type', contentType);
  const method = req.method;
  const response = await fetch(target, {
    method,
    headers,
    body: method === 'GET' || method === 'HEAD' ? undefined : await req.text(),
    cache: 'no-store',
  });
  const outbound = new Headers();
  const type = response.headers.get('content-type');
  if (type) outbound.set('content-type', type);
  const result = new Response(await response.arrayBuffer(), { status: response.status, headers: outbound });
  const cookies = typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : [];
  if (cookies.length === 0) {
    const single = response.headers.get('set-cookie');
    if (single) result.headers.append('set-cookie', single);
  } else {
    cookies.forEach((value) => result.headers.append('set-cookie', value));
  }
  return result;
}

export const dynamic = 'force-dynamic';
export const GET = proxy;
export const POST = proxy;
export const PATCH = proxy;
export const PUT = proxy;
export const DELETE = proxy;
