// Shared: asks Stripe whether a checkout is complete. STRIPE_KEY is a restricted key with "Checkout Sessions: Read" only,
// set by Kev in Cloudflare's settings. A $0 order (the friends' code) counts too.
export async function orderOk(env, id) {
  if (!id || !/^cs_(test|live)_[A-Za-z0-9]+$/.test(id) || !env.STRIPE_KEY) return false;
  const r = await fetch(`https://api.stripe.com/v1/checkout/sessions/${id}`, { headers: { Authorization: `Bearer ${env.STRIPE_KEY}` } });
  if (!r.ok) return false;
  const s = await r.json();
  return s.status === 'complete' && (s.payment_status === 'paid' || s.payment_status === 'no_payment_required');
}
