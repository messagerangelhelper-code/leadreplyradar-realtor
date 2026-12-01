// Realtor scores in the `realtor` Supabase schema.
// Every call runs as the signed-in realtor (their own token), so row-level
// security keeps each realtor to their own rows. No service_role key is used.
import { SB_URL, SB_KEY } from './customer';
import { scoreEmail, groupVendorDomains, DEFAULT_VENDOR_DOMAINS } from './realtor-score.mjs';

async function realtorRest(user, path, opts = {}) {
  const write = opts.method && opts.method !== 'GET';
  const r = await fetch(SB_URL + '/rest/v1/' + path, {
    ...opts,
    cache: 'no-store',
    headers: {
      apikey: SB_KEY,
      Authorization: 'Bearer ' + user.token,
      'Content-Type': 'application/json',
      // tables live in the `realtor` schema, not `public`
      [write ? 'Content-Profile' : 'Accept-Profile']: 'realtor',
      ...(opts.headers || {}),
    },
  });
  const text = await r.text();
  const j = text ? JSON.parse(text) : null;
  if (!r.ok) throw new Error((j && (j.message || j.error)) || 'Database error ' + r.status);
  return j;
}

// The realtor's portal / transaction / title / lender domains. A new account
// gets the defaults the first time (the seed adds each one only once).
const vendorCache = new Map(); // user id -> { at, groups }
export async function vendorDomainsFor(user) {
  const hit = vendorCache.get(user.id);
  if (hit && Date.now() - hit.at < 5 * 60 * 1000) return hit.groups;
  let rows = await realtorRest(user, 'vendor_domains?select=kind,domain');
  if (!rows || !rows.length) {
    await realtorRest(user, 'rpc/seed_vendor_domains', { method: 'POST', body: '{}' });
    rows = await realtorRest(user, 'vendor_domains?select=kind,domain');
  }
  const groups = groupVendorDomains(rows);
  vendorCache.set(user.id, { at: Date.now(), groups });
  return groups;
}

export function realtorScoreItem(item, vendors = DEFAULT_VENDOR_DOMAINS) {
  const from = item.fromName && item.fromAddress ? item.fromName + ' <' + item.fromAddress + '>' : item.fromAddress || item.fromName || '';
  const r = scoreEmail({ from, subject: item.subject, body: item.body || item.preview || '' }, vendors);
  return { intent: r.intent, threat: r.threat, category: r.category, tags: r.tags };
}

// Saves scores for emails not saved yet this server run (updates if already there).
const savedKeys = new Map(); // user id -> Set of message keys
export async function saveScores(user, scored) {
  const done = savedKeys.get(user.id) || new Set();
  const rows = scored
    .filter((s) => !done.has(s.item.id))
    .map((s) => ({
      user_id: user.id,
      message_key: s.item.id,
      from_addr: s.item.fromAddress || null,
      subject: String(s.item.subject || '').slice(0, 500),
      received_at: s.item.date || null,
      intent: s.score.intent,
      threat: s.score.threat,
      category: s.score.category,
      tags: s.score.tags,
      scored_at: new Date().toISOString(),
    }));
  if (!rows.length) return 0;
  for (let i = 0; i < rows.length; i += 200) {
    await realtorRest(user, 'messages?on_conflict=user_id,message_key', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(rows.slice(i, i + 200)),
    });
  }
  rows.forEach((r) => done.add(r.message_key));
  savedKeys.set(user.id, done);
  if (savedKeys.size > 1000) savedKeys.delete(savedKeys.keys().next().value);
  return rows.length;
}
