// Runs only when no file has the address asked for: a folder gets its index.html, and anything else the 404 page.
export default {
  async fetch(request, env) {
    const url = new URL(request.url), file = path => env.ASSETS.fetch(new Request(new URL(path, url), request));
    if (url.pathname.endsWith('/')) {
      const page = await file(`${url.pathname}index.html`);
      if (page.status !== 404) return page;
    }
    const missing = await env.ASSETS.fetch(new URL('/404.html', url));
    return new Response(missing.body, { status: 404, headers: missing.headers });
  },
};
