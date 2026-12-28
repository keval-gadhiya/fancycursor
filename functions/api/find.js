// POST /api/find  {email}  ->  {ok:true, id} when this email has a complete order for our payment link, else {ok:false}.
// Lets a buyer get back to their own download page by typing the email they paid with (for updates).
// Uses the same read-only Stripe key as /api/order (Checkout Sessions: Read). Shows no order details, one neutral answer
// when nothing is found, and allows a few tries per visitor every 10 minutes.
const TRIES = 6, WINDOW = 600;
export async function onRequestPost({ request, env }) {
  const no = (status = 200) => Response.json({ ok: false }, { status, headers: { 'Cache-Control': 'no-store' } });
  // a few tries per visitor (best effort, per Cloudflare location)
  const ip = request.headers.get('CF-Connecting-IP') || 'x', key = new Request('https://rate.fancycursor/find/' + encodeURIComponent(ip));
  const cache = caches.default, hit = await cache.match(key), n = hit ? +(await hit.text()) : 0;
  if (n >= TRIES) return no(429);
  await cache.put(key, new Response(String(n + 1), { headers: { 'Cache-Control': `max-age=${WINDOW}` } }));
  if (!env.STRIPE_KEY || !env.PAYMENT_LINK) return no();
  let email = '';
  try { email = String((await request.json()).email || '').trim(); } catch (e) {}
  if (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return no();
  const gh = { Authorization: `Bearer ${env.STRIPE_KEY}` };
  for (const e of [...new Set([email, email.toLowerCase()])]) {
    // Stripe takes either the email or the payment link as a filter, not both: ask by email, check the link here
    const q = new URLSearchParams({ 'customer_details[email]': e, status: 'complete', limit: '100' });
    const r = await fetch('https://api.stripe.com/v1/checkout/sessions?' + q, { headers: gh });
    if (!r.ok) { console.log('find: stripe status', r.status, ((await r.json().catch(() => ({}))).error || {}).message); continue; }   // shows in the Cloudflare log, no details
    const s = ((await r.json()).data || []).find(x => x.payment_link === env.PAYMENT_LINK && (x.payment_status === 'paid' || x.payment_status === 'no_payment_required'));
    if (s) return Response.json({ ok: true, id: s.id }, { headers: { 'Cache-Control': 'no-store' } });
  }
  return no();
}
