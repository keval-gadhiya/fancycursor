import { orderOk } from './_order.js';
// GET /api/order?session_id=cs_...  ->  {ok:true|false}
export async function onRequestGet({ request, env }) {
  const id = new URL(request.url).searchParams.get('session_id');
  return Response.json({ ok: await orderOk(env, id) }, { headers: { 'Cache-Control': 'no-store' } });
}
