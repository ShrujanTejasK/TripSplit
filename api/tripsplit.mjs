import worker from '../worker/index.js';

const backend = 'https://tripsplit-shrujan-room.valiantfig3.chatgpt.site';

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const path = url.searchParams.get('route') || '/';
    if (path === '/' || /^\/r\/[a-f0-9-]{36}$/.test(path)) {
      return worker.fetch(new Request(new URL(path, url.origin)));
    }
    if (path !== '/manage' && !/^\/api\/[a-f0-9-]{36}$/.test(path)) {
      return new Response(null, { status: 404 });
    }
    if (!['GET','POST'].includes(request.method)) return new Response(null, {status:405});
    const headers = new Headers();
    if (request.headers.has('Authorization')) headers.set('Authorization', request.headers.get('Authorization'));
    let body;
    if (request.method === 'POST') {
      if (request.headers.get('Origin') !== url.origin || !request.headers.get('Content-Type')?.includes('application/json')) return new Response(null, {status:403});
      body = await request.text();
      if (body.length > 16000) return new Response(null, {status:413});
      headers.set('Origin', backend);
      headers.set('Content-Type', 'application/json');
    }
    const response = await fetch(backend + path, { method: request.method, headers, body, redirect:'error' });
    const responseHeaders = {'Cache-Control':'no-store','Referrer-Policy':'no-referrer','Content-Type':'application/json'};
    if (path === '/manage' && response.ok && request.method === 'POST') {
      const group = await response.json();
      for (const member of group.members) member.url = member.url.replace(backend, url.origin);
      return Response.json(group, {status:response.status,headers:responseHeaders});
    }
    return new Response(response.body, {status:response.status,headers:responseHeaders});
  }
};
