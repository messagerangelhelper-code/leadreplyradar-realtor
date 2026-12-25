// Realtor scoring for LeadReplyRadar (realtor version).
//
// A pure function: no database, no network. Give it one email and the
// account's vendor domains; it returns two scores (0-100) and a category.
//
//   intent  how likely this is a real buyer or seller lead
//   threat  how likely it is phishing or a scam
//
// Categories, checked in this order:
//   1. threat        threat >= 60 (beats everything, even a vendor address)
//   2. portal_lead   sender is a lead portal (Zillow, Realtor.com, ...); intent starts at 70
//   3. vendor        title, lender or transaction domain, or a role address (support@, billing@ ...)
//   4. direct_lead   a person writing with intent >= 60
//   5. other         everything else

import { PROFESSIONS, GENERIC_SIGNALS, PHONE_RE, SCHEDULING_ANY, PRICE_RE, detectLanguage } from './professions.mjs';

export const DEFAULT_VENDOR_DOMAINS = {
  portal: ['zillow.com', 'realtor.com', 'redfin.com', 'homes.com', 'trulia.com', 'opcity.com', 'homelight.com'],
  transaction: ['docusign.net', 'docusign.com', 'dotloop.com', 'skyslope.com', 'authentisign.com'],
  title: [],
  lender: [],
};

export const THREAT_CUTOFF = 60;
export const DIRECT_LEAD_CUTOFF = 60;
export const PORTAL_INTENT_FLOOR = 70;

// Brands scammers pretend to be. If the display name or subject claims one of
// these but the sender domain isn't theirs, it's a look-alike.
const BRANDS = {
  zillow: ['zillow.com'],
  'realtor.com': ['realtor.com', 'move.com'],
  redfin: ['redfin.com'],
  docusign: ['docusign.net', 'docusign.com'],
  dotloop: ['dotloop.com'],
  paypal: ['paypal.com'],
  microsoft: ['microsoft.com', 'outlook.com'],
  google: ['google.com', 'gmail.com'],
  apple: ['apple.com', 'icloud.com'],
  'wells fargo': ['wellsfargo.com'],
  chase: ['chase.com'],
  'bank of america': ['bankofamerica.com', 'bofa.com'],
  stripe: ['stripe.com'],
  amazon: ['amazon.com'],
  netflix: ['netflix.com'],
  facebook: ['facebook.com', 'facebookmail.com', 'meta.com'],
  venmo: ['venmo.com'],
  zelle: ['zellepay.com'],
  usps: ['usps.com'],
  fedex: ['fedex.com'],
  ups: ['ups.com'],
  irs: ['irs.gov'],
};

const ROLE_LOCALS = ['support', 'billing', 'noreply', 'no-reply', 'donotreply', 'do-not-reply', 'info', 'notifications', 'notification', 'admin', 'help', 'service', 'accounts', 'security', 'team', 'hello', 'news', 'newsletter', 'marketing'];

// Intent phrase signals: each adds its weight once.
const INTENT_SIGNALS = [
  { tag: 'preapproved', w: 30, re: /\bpre[- ]?approv(ed|al)\b/ },
  { tag: 'buying', w: 25, re: /\b(looking|want(ing)?|ready|hoping|plan(ning)?)\s+to\s+(buy|purchase)\b|\b(buy|purchase)\s+a\s+(home|house|condo|place|property)\b|\bfirst[- ]time\s+(home\s*)?buyer/ },
  { tag: 'selling', w: 25, re: /\b(want(ing)?|looking|ready|plan(ning)?|thinking(\s+about|\s+of)?)\s+(to\s+)?sell(ing)?\b|\blist(ing)?\s+my\s+(home|house|condo|property)\b|\bsell\s+my\s+(home|house|condo|place|property)\b/ },
  { tag: 'valuation', w: 25, re: /\bwhat('?s| is| would)\s+(it|my|our|the|this)\b[^.?!\n]{0,25}\bworth\b|\bhome\s+valu(e|ation)\b|\bhow\s+much\s+(is|could|would|can)\s+(my|our)\s+(home|house|place|property)\b/ },
  { tag: 'showing', w: 20, re: /\b(schedule|book|set\s+up)\s+a\s+(showing|tour|viewing)\b|\b(see|tour|view)\s+(the|this|that|it|\d+\s+\w+)/ },
  { tag: 'address', w: 15, re: /\b\d{2,6}\s+[a-z]+(\s+[a-z]+)?\s+(st|street|ave|avenue|rd|road|dr|drive|ln|lane|blvd|ct|court|way|pl|place|cir)\b|\bmls\s*#?\s*\d+/ },
  { tag: 'price', w: 15, re: /\$\s?\d[\d,]*(\.\d+)?\s*(k|m)?\b|\b\d{3}k\b|\bbudget\b/ },
  { tag: 'home_words', w: 5, re: /\b(home|house|condo|townhome|property|listing|offer|closing)\b/ },
];

// Human scheduling words: a person proposing a time. These raise intent.
// Urgency words ("urgent", "asap", "act now") are deliberately NOT here.
const SCHEDULING = /\b(this|next)\s+(weekend|week|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|\b(on\s+)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|\btomorrow\b|\btonight\b|\b(at|around)\s+\d{1,2}(:\d{2})?\s*(am|pm)?\b|\bfree\s+(to\s+meet|tomorrow|today|on)\b/;

// Threat signals: each adds its weight once.
const THREAT_SIGNALS = [
  { tag: 'credentials', w: 30, re: /\b(verify|confirm|update|validate|re-?enter)\s+(your\s+)?(account|password|login|credentials|identity|details)\b|\b(password|login)\s+(expired|expires|reset)\b|\bsign\s+in\s+to\s+(avoid|keep|restore)/ },
  { tag: 'money_ask', w: 30, re: /\bwire\s+(the\s+)?(funds|money|transfer|instructions)\b|\bgift\s*cards?\b|\b(update|confirm)\s+(your\s+)?(payment|billing|bank)\b|\bnew\s+(wire|bank)\s+(instructions|details|account)\b|\bcrypto|\bbitcoin\b/ },
  { tag: 'pressure', w: 15, re: /\b(suspend(ed)?|deactivat(ed|ion)|locked|terminat(ed|ion)|closed)\b.*\b(account|listing|profile)\b|\b(account|listing|profile)\b.*\b(suspend(ed)?|deactivat(ed|ion)|locked|terminat(ed|ion))\b|\bwithin\s+(24|48|72)\s+hours\b|\bimmediate(ly)?\s+action\b/ },
  { tag: 'bad_link', w: 20, re: /https?:\/\/(\d{1,3}\.){3}\d{1,3}|https?:\/\/(bit\.ly|tinyurl\.com|t\.co|goo\.gl|is\.gd|cutt\.ly|rb\.gy)\//i },
];

const clamp = (n) => Math.max(0, Math.min(100, Math.round(n)));

export function parseAddress(raw) {
  const s = String(raw || '').trim();
  const m = s.match(/^(.*?)<\s*([^>]+)\s*>\s*$/);
  const email = (m ? m[2] : s).trim().toLowerCase();
  const name = (m ? m[1] : '').replace(/["']/g, '').trim().toLowerCase();
  const at = email.lastIndexOf('@');
  return { name, email, local: at > 0 ? email.slice(0, at) : email, domain: at > 0 ? email.slice(at + 1) : '' };
}

// True when domain is the listed domain or a subdomain of it (mail.zillow.com -> zillow.com).
export function domainMatches(domain, listed) {
  const d = String(domain || '').toLowerCase();
  const l = String(listed || '').toLowerCase().replace(/^@/, '');
  return !!d && !!l && (d === l || d.endsWith('.' + l));
}

function kindOf(domain, vendorDomains) {
  for (const kind of ['portal', 'transaction', 'title', 'lender']) {
    if ((vendorDomains[kind] || []).some((l) => domainMatches(domain, l))) return kind;
  }
  return null;
}

// vendorDomains: { portal: [...], transaction: [...], title: [...], lender: [...] }
// (rows from realtor.vendor_domains grouped by kind; defaults if not given)
// professions: the account's professions (see professions.mjs). Realtor uses the
// detailed home-buying signals; every other profession uses its trade words plus
// the customer phrases any business gets (quote, appointment, hire) in six languages.
export function scoreEmail(email, vendorDomains = DEFAULT_VENDOR_DOMAINS, professions = ['realtor']) {
  const from = parseAddress(email.from);
  const replyTo = email.replyTo ? parseAddress(email.replyTo) : null;
  const subject = String(email.subject || '');
  const body = String(email.body || email.text || '');
  const text = (subject + '\n' + body).toLowerCase();
  const tags = [];

  // ---------- threat (first) ----------
  let threat = 0;
  for (const s of THREAT_SIGNALS) {
    if (s.re.test(s.tag === 'bad_link' ? subject + '\n' + body : text)) {
      threat += s.w;
      tags.push('threat:' + s.tag);
    }
  }
  const word = (hay, b) => new RegExp('(^|[^a-z])' + b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z]|$)').test(hay);
  const domainWord = (b) => from.domain.replace(/\./g, ' ').split(/[\s-]+/).includes(b.replace(/\s+/g, ''));
  const claimed = Object.keys(BRANDS).find((b) => word(from.name, b) || word(subject.toLowerCase(), b) || domainWord(b));
  if (claimed && !BRANDS[claimed].some((d) => domainMatches(from.domain, d))) {
    threat += 35;
    tags.push('threat:lookalike_sender');
  }
  if (replyTo && replyTo.domain && from.domain && replyTo.domain !== from.domain) {
    threat += 10;
    tags.push('threat:reply_to_mismatch');
  }
  threat = clamp(threat);

  // ---------- intent ----------
  let intent = 0;
  const realtor = professions.includes('realtor');
  const trades = professions.filter((p) => p !== 'realtor' && PROFESSIONS[p]);
  for (const s of realtor ? INTENT_SIGNALS : []) {
    if (s.re.test(text)) {
      intent += s.w;
      tags.push('intent:' + s.tag);
    }
  }
  // Prices and proposed times only count in a real-estate context, so a shop's
  // "$50" or "this week only" sale adds nothing.
  const homeContext = ['buying', 'selling', 'valuation', 'showing', 'address', 'preapproved', 'home_words'].some((t) => tags.includes('intent:' + t));
  if (!homeContext && tags.includes('intent:price')) {
    intent -= INTENT_SIGNALS.find((s) => s.tag === 'price').w;
    tags.splice(tags.indexOf('intent:price'), 1);
  }
  if (homeContext && SCHEDULING.test(text)) {
    intent += 15;
    tags.push('intent:scheduling');
  }
  // Phrase rule: a clear buy/sell ask plus a concrete detail (address, price,
  // valuation or a proposed time) is a strong lead.
  const ask = tags.includes('intent:buying') || tags.includes('intent:selling') || tags.includes('intent:preapproved') || tags.includes('intent:showing');
  const concrete = ['intent:address', 'intent:price', 'intent:valuation', 'intent:scheduling'].filter((t) => tags.includes(t)).length;
  if (ask && concrete >= 2) {
    intent += 20;
    tags.push('intent:strong_combo');
  }

  // Other professions: trade words, plus customer phrases, plus a concrete detail.
  if (trades.length) {
    const trade = trades.find((p) => PROFESSIONS[p][2] && PROFESSIONS[p][2].test(text));
    if (trade) {
      intent += 20;
      tags.push('intent:trade:' + trade);
    }
    let asks = 0;
    for (const s of GENERIC_SIGNALS) {
      if (s.re.test(text)) {
        intent += s.w;
        asks += 1;
        tags.push('intent:' + s.tag);
      }
    }
    if (trade || asks) {
      let concrete = 0;
      if (PHONE_RE.test(body)) { intent += 10; concrete += 1; tags.push('intent:phone'); }
      if (!tags.includes('intent:scheduling') && SCHEDULING_ANY.test(text)) { intent += 15; concrete += 1; tags.push('intent:scheduling'); }
      if (!tags.includes('intent:price') && PRICE_RE.test(text)) { intent += 10; concrete += 1; tags.push('intent:price'); }
      if (trade && asks) {
        intent += 15 + (concrete ? 10 : 0);
        tags.push('intent:strong_combo');
      }
    }
  }

  // ---------- category ----------
  const kind = kindOf(from.domain, vendorDomains);
  const role = ROLE_LOCALS.includes(from.local) || /^(no-?reply|do-?not-?reply)/.test(from.local);
  let category;
  if (threat >= THREAT_CUTOFF) {
    category = 'threat';
    intent = Math.min(intent, 20);
  } else if (kind === 'portal') {
    category = 'portal_lead';
    intent = Math.max(intent, PORTAL_INTENT_FLOOR);
  } else if (kind || role) {
    category = 'vendor';
    if (kind) tags.push('vendor:' + kind);
    intent = Math.min(intent, 30);
  } else if (intent >= DIRECT_LEAD_CUTOFF) {
    category = 'direct_lead';
  } else {
    category = 'other';
  }

  return { intent: clamp(intent), threat, category, tags, language: detectLanguage(subject + '\n' + body) };
}

// Groups rows from realtor.vendor_domains ({ kind, domain }) for scoreEmail.
export function groupVendorDomains(rows) {
  const out = { portal: [], transaction: [], title: [], lender: [] };
  for (const r of rows || []) if (out[r.kind]) out[r.kind].push(r.domain);
  return out;
}
