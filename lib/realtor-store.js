// Realtor scores in the `realtor` Supabase schema.
// Every call runs as the signed-in realtor (their own token), so row-level
// security keeps each realtor to their own rows. No service_role key is used.
import { SB_URL, SB_KEY } from './customer';
import { scoreEmail, groupVendorDomains, DEFAULT_VENDOR_DOMAINS } from './realtor-score.mjs';
import { defaultDomainsFor, cleanProfessions, cleanLanguages } from './professions.mjs';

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

// ---------- professions and languages ----------
const settingsCache = new Map(); // user id -> { at, settings }
export async function settingsFor(user) {
  const hit = settingsCache.get(user.id);
  if (hit && Date.now() - hit.at < 5 * 60 * 1000) return hit.settings;
  let settings = { professions: ['realtor'], languages: ['en'], saved: false };
  try {
    const rows = await realtorRest(user, 'settings?select=professions,languages');
    if (rows && rows[0]) settings = { professions: cleanProfessions(rows[0].professions), languages: cleanLanguages(rows[0].languages), saved: true };
  } catch (e) {
    // table not there yet: behave as a realtor account
  }
  settingsCache.set(user.id, { at: Date.now(), settings });
  return settings;
}

export async function saveSettings(user, professions, languages) {
  const settings = { professions: cleanProfessions(professions), languages: cleanLanguages(languages) };
  await realtorRest(user, 'settings?on_conflict=user_id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ user_id: user.id, ...settings, updated_at: new Date().toISOString() }),
  });
  // Add the lead sites and work tools for any newly picked profession.
  const add = defaultDomainsFor(settings.professions);
  const rows = [...add.portal.map((d) => ({ kind: 'portal', domain: d })), ...add.transaction.map((d) => ({ kind: 'transaction', domain: d }))]
    .map((r) => ({ user_id: user.id, ...r }));
  if (rows.length) {
    await realtorRest(user, 'vendor_domains?on_conflict=user_id,kind,domain', {
      method: 'POST',
      headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
      body: JSON.stringify(rows),
    });
  }
  settingsCache.set(user.id, { at: Date.now(), settings: { ...settings, saved: true } });
  forgetVendors(user.id);
  return settings;
}

// The realtor's portal / transaction / title / lender domains. A new account
// gets the defaults the first time (the seed adds each one only once).
const vendorCache = new Map(); // user id -> { at, groups }
export async function vendorDomainsFor(user) {
  const hit = vendorCache.get(user.id);
  if (hit && Date.now() - hit.at < 5 * 60 * 1000) return hit.groups;
  let rows = await realtorRest(user, 'vendor_domains?select=kind,domain');
  if (!rows || !rows.length) {
    const { professions } = await settingsFor(user);
    if (professions.length === 1 && professions[0] === 'realtor') {
      await realtorRest(user, 'rpc/seed_vendor_domains', { method: 'POST', body: '{}' });
    } else {
      const add = defaultDomainsFor(professions);
      const seed = [...add.portal.map((d) => ({ kind: 'portal', domain: d })), ...add.transaction.map((d) => ({ kind: 'transaction', domain: d }))]
        .map((r) => ({ user_id: user.id, ...r }));
      if (seed.length) {
        await realtorRest(user, 'vendor_domains?on_conflict=user_id,kind,domain', {
          method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify(seed),
        });
      }
    }
    rows = await realtorRest(user, 'vendor_domains?select=kind,domain');
  }
  const groups = groupVendorDomains(rows);
  vendorCache.set(user.id, { at: Date.now(), groups });
  return groups;
}

// ---------- the realtor's own domains (Alerts tab and onboarding) ----------
export function forgetVendors(userId) {
  vendorCache.delete(userId);
  savedKeys.delete(userId); // re-save scores, since labels may change
}

export async function listVendorRows(user) {
  await vendorDomainsFor(user); // seeds the defaults the first time
  return (await realtorRest(user, 'vendor_domains?select=id,kind,domain&order=kind.asc,domain.asc')) || [];
}

// Accepts an email address, a website or a bare domain; returns e.g. "lonestartitle.com".
export function cleanDomain(input) {
  let d = String(input || '').trim().toLowerCase();
  if (d.includes('@')) d = d.slice(d.lastIndexOf('@') + 1);
  d = d.replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').split(/[/?#:\s]/)[0];
  return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(d) ? d : '';
}

export async function addVendor(user, kind, input) {
  const domain = cleanDomain(input);
  if (!['portal', 'transaction', 'title', 'lender'].includes(kind)) throw new Error('Pick title company, lender, lead site or deal tool.');
  if (!domain) throw new Error("That doesn't look like an email address or website.");
  await realtorRest(user, 'vendor_domains?on_conflict=user_id,kind,domain', {
    method: 'POST',
    headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
    body: JSON.stringify({ user_id: user.id, kind, domain }),
  });
  forgetVendors(user.id);
  return domain;
}

export async function removeVendor(user, id) {
  await realtorRest(user, 'vendor_domains?id=eq.' + encodeURIComponent(id), { method: 'DELETE' });
  forgetVendors(user.id);
}

export function realtorScoreItem(item, vendors = DEFAULT_VENDOR_DOMAINS, professions = ['realtor']) {
  const from = item.fromName && item.fromAddress ? item.fromName + ' <' + item.fromAddress + '>' : item.fromAddress || item.fromName || '';
  const r = scoreEmail({ from, subject: item.subject, body: item.body || item.preview || '' }, vendors, professions);
  return { intent: r.intent, threat: r.threat, category: r.category, tags: r.tags, language: r.language };
}

// Saves scores for emails not saved yet this server run (updates if already there).
const savedKeys = new Map(); // user id -> Map of message key -> saved category
export async function saveScores(user, scored) {
  const done = savedKeys.get(user.id) || new Map();
  const rows = scored
    .filter((s) => done.get(s.item.id) !== s.score.category + ':' + s.score.intent)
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
      language: s.score.language || null,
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
  rows.forEach((r) => done.set(r.message_key, r.category + ':' + r.intent));
  savedKeys.set(user.id, done);
  if (savedKeys.size > 1000) savedKeys.delete(savedKeys.keys().next().value);
  return rows.length;
}
