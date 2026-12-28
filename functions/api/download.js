import { orderOk } from './_order.js';
// GET /api/download?os=mac|win&session_id=cs_...
// Checks the order again, then sends the buyer to a GitHub download link that expires within minutes.
// The files sit in a private repo's release (FILES_REPO, FILES_TAG); GITHUB_TOKEN can only read that repo.
const NAMES = { mac: /\.dmg$/i, win: /\.exe$/i };
export async function onRequestGet({ request, env }) {
  const u = new URL(request.url), os = u.searchParams.get('os'), id = u.searchParams.get('session_id');
  if (!NAMES[os]) return new Response('Unknown download', { status: 400 });
  if (!(await orderOk(env, id))) return new Response('This order is not complete.', { status: 403 });
  const gh = { Authorization: `Bearer ${env.GITHUB_TOKEN}`, 'User-Agent': 'fancycursor-site', 'X-GitHub-Api-Version': '2022-11-28' };
  // the newest release unless FILES_TAG names one, so every buyer's old link gives the newest version
  const tag = env.FILES_TAG && env.FILES_TAG !== 'latest' ? `tags/${env.FILES_TAG}` : 'latest';
  const rel = await fetch(`https://api.github.com/repos/${env.FILES_REPO}/releases/${tag}`, { headers: gh });
  if (!rel.ok) return new Response('Download not found', { status: 502 });
  const asset = (await rel.json()).assets.find(a => NAMES[os].test(a.name));
  if (!asset) return new Response('Download not found', { status: 404 });
  const a = await fetch(asset.url, { headers: { ...gh, Accept: 'application/octet-stream' }, redirect: 'manual' });
  const loc = a.headers.get('Location');
  if (!loc) return new Response('Download not ready', { status: 502 });
  return new Response(null, { status: 302, headers: { Location: loc, 'Cache-Control': 'no-store' } });
}
