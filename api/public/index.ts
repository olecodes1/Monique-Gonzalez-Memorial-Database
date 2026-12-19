export default {
  async fetch(request: Request) {
    if (request.method !== 'GET') {
      return new Response(JSON.stringify({ error: 'Method not allowed.' }), {
        status: 405,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      });
    }

    try {
      const url = new URL(request.url);
      const kind = url.pathname.endsWith('/api/public/rotator') ? 'rotator' : 'public';
      if (kind === 'rotator') {
        const step = Number(url.searchParams.get('step')) || 0;
        return new Response(JSON.stringify({ step, kind: 'rotator' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
        });
      }
      return new Response(JSON.stringify({ name: 'Monique Gonzalez Memorial', public: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      });
    } catch (err) {
      return new Response(JSON.stringify({ error: 'Internal server error.' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      });
    }
  },
};
