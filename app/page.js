'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ToolsPanel from './tools-panel';
import Landing from './landing';

const POLL_MS = 60 * 1000;
const REPEAT_MS = 8 * 1000;
const TAG_CLASS = {
  Hot: 'tag-hot',
  Interested: 'tag-int',
  Question: 'tag-q',
  Meeting: 'tag-meet',
  Account: 'tag-acct',
  Unsubscribe: 'tag-unsub',
  'Check sender': 'tag-warn',
  'In Brevo': 'tag-int',
  'Needs your decision': 'tag-hot',
  'Routine': 'tag-int',
  'Noise': 'tag-unsub',
};
const AI_LABEL = { decision: 'Needs your decision', routine: 'Routine', noise: 'Noise' };
const AI_FILTER = { Decide: 'decision', Routine: 'routine', Noise: 'noise' };
// Filters the AI agent buttons on the Tools page use.
const TOPIC_FILTER = {
  'Invoices & bills': ['money'],
  'Support & new clients': ['support', 'new_client'],
  'Meeting requests': ['meeting'],
  'Waiting on you': ['follow_up'],
};
const DEFAULT_SETTINGS = { volume: 0.6, beepAll: true, repeatHot: true, popups: false };

function load(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch (e) {
    return fallback;
  }
}
function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {}
}
function initials(name) {
  return (name || '?')
    .replace(/[^A-Za-z ]/g, '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || '?';
}
function ago(iso) {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'now';
  if (m < 60) return m + 'm';
  const h = Math.round(m / 60);
  if (h < 24) return h + 'h';
  return Math.round(h / 24) + 'd';
}
function scoreClass(s) {
  if (s >= 80) return 'score-hot';
  if (s >= 50) return 'score-mid';
  if (s >= 30) return 'score-low';
  return 'score-cold';
}

// ---------- sound ----------
// Two ways to beep: Web Audio when the browser has it running, and a plain audio
// clip as a backup (phones often keep Web Audio asleep until a full tap).
let audioCtx = null;
let beepVol = 0.6; // 0 = off, 0.25 = low, 0.6 = loud
let beepUrl = null;

function beepClip() {
  if (beepUrl) return beepUrl;
  // 4 short tones (880/660 Hz), 16-bit mono WAV made on the spot.
  const rate = 22050, tone = 0.2, gap = 0.08, n = 4;
  const total = Math.round(rate * (tone + gap) * n);
  const buf = new ArrayBuffer(44 + total * 2), v = new DataView(buf);
  const str = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + total * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, total * 2, true);
  for (let i = 0; i < total; i++) {
    const t = i / rate, k = Math.floor(t / (tone + gap)), local = t - k * (tone + gap);
    let x = 0;
    if (local < tone) {
      const f = k % 2 ? 660 : 880, env = Math.min(1, local / 0.01, (tone - local) / 0.02);
      x = (Math.sin(2 * Math.PI * f * t) > 0 ? 1 : -1) * 0.5 * env;
    }
    v.setInt16(44 + i * 2, Math.round(x * 32767), true);
  }
  let bin = '';
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
  beepUrl = 'data:audio/wav;base64,' + btoa(bin);
  return beepUrl;
}

function playClip() {
  try {
    const a = new Audio(beepClip());
    a.volume = Math.max(0, Math.min(1, beepVol / 0.6));
    const p = a.play();
    if (p && p.catch) p.catch(() => {});
    return true;
  } catch (e) {
    return false;
  }
}

function scheduleTones(times) {
  const start = audioCtx.currentTime + 0.03;
  for (let i = 0; i < times; i++) {
    const t = start + i * 0.28;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'square';
    osc.frequency.value = i % 2 ? 660 : 880;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, beepVol), t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + 0.22);
  }
}

// Returns false only when the browser has not allowed sound yet (no tap on this page).
function beep(times = 1) {
  if (beepVol <= 0) return true;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
  } catch (e) {}
  if (audioCtx && audioCtx.state === 'running') {
    scheduleTones(times);
    return true;
  }
  // Web Audio is asleep: try to wake it, and use the audio clip meanwhile.
  if (audioCtx) Promise.resolve(audioCtx.resume()).catch(() => {});
  const played = playClip();
  const allowed = typeof navigator !== 'undefined' && navigator.userActivation ? navigator.userActivation.hasBeenActive : played;
  return Boolean(allowed);
}

// ---------- subscription plans (Stripe checkout, 14-day free trial) ----------
const PLANS = [
  { name: 'Starter', price: 19, for: 'One inbox, for solo agents', url: 'https://buy.stripe.com/9B6eVfdiEfWxgNH4LDak003' },
  { name: 'Pro', price: 29, for: 'Busy agents juggling many buyers and sellers', url: 'https://buy.stripe.com/bJefZj6Ug6lX8hb7XPak004' },
  { name: 'Business', price: 49, for: 'Teams and brokerages', url: 'https://buy.stripe.com/5kQ28t3I4h0B40V5PHak005' },
];
function planLink(p, email, userId) {
  if (!email) return p.url;
  const q = new URLSearchParams({ prefilled_email: email });
  if (userId) q.set('client_reference_id', userId);
  return p.url + '?' + q.toString();
}
function Plans({ email }) {
  return (
    <div className="card" id="plans" style={{ marginTop: 14 }}>
      <h3 style={{ marginTop: 0 }}>Plans</h3>
      <p className="muted small">Every plan starts with a 14-day free trial. Checkout asks for a card, but nothing is charged until day 15. Cancel before then and you won't be charged.</p>
      {PLANS.map((p) => (
        <div key={p.name} className="card" style={{ marginBottom: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <strong>{p.name}</strong>
            <span><strong style={{ fontSize: 22 }}>${p.price}</strong><span className="muted small"> / month</span></span>
          </div>
          <p className="muted small" style={{ margin: '4px 0 10px' }}>{p.for}</p>
          <a className="btn btn-blue full" href={planLink(p, email)} target="_blank" rel="noopener noreferrer">Start free trial</a>
        </div>
      ))}
    </div>
  );
}

// ---------- customer: connect your inbox ----------
const PROVIDER_HELP = {
  gmail: { label: 'Gmail', help: 'Turn on 2-Step Verification, then make an app password at myaccount.google.com/apppasswords.', link: 'https://myaccount.google.com/apppasswords' },
  outlook: { label: 'Outlook / Hotmail / Microsoft 365', help: 'Make an app password at account.microsoft.com → Security → Advanced security options. Some work accounts block this; ask your IT team.', link: 'https://account.microsoft.com/security' },
  yahoo: { label: 'Yahoo Mail', help: 'Yahoo Account security → Generate app password.', link: 'https://login.yahoo.com/account/security' },
  icloud: { label: 'iCloud Mail', help: 'appleid.apple.com → Sign-In and Security → App-Specific Passwords.', link: 'https://appleid.apple.com' },
  aol: { label: 'AOL Mail', help: 'AOL Account security → Generate app password.', link: 'https://login.aol.com/account/security' },
  zoho: { label: 'Zoho Mail', help: 'Zoho Accounts → Security → App passwords. IMAP must be on in Zoho Mail settings.', link: 'https://accounts.zoho.com' },
};

function ConnectInbox({ onDone, current }) {
  const [provider, setProvider] = useState('gmail');
  const [email, setEmail] = useState(current || '');
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const p = PROVIDER_HELP[provider];
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg('Checking your inbox sign-in…');
    try {
      const res = await apiFetch('/api/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider, email, pass }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok || !j.ok) throw new Error(j.error || 'Could not connect. Try again.');
      setPass('');
      setMsg('');
      onDone && onDone();
    } catch (err) {
      setMsg(String(err.message || err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="card" onSubmit={submit}>
      <h2 style={{ marginTop: 0 }}>{current ? 'Change your inbox' : 'Connect your inbox'}</h2>
      <p className="small">LeadReplyRadar reads your inbox only to score and sort it. It never deletes mail, marks it read, or sends anything on its own.</p>
      <label className="small muted">Email provider</label>
      <select value={provider} onChange={(e) => setProvider(e.target.value)} style={{ width: '100%', marginBottom: 10 }}>
        {Object.entries(PROVIDER_HELP).map(([id, x]) => (
          <option key={id} value={id}>{x.label}</option>
        ))}
      </select>
      <label className="small muted">Email address</label>
      <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" required autoComplete="email" />
      <label className="small muted">App password (not your normal password)</label>
      <input type="password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder="16-character app password" required autoComplete="off" />
      <p className="muted small">
        {p.help}{' '}
        <a href={p.link} target="_blank" rel="noopener noreferrer" style={{ color: 'inherit', textDecoration: 'underline' }}>Open</a>
      </p>
      <p className="muted small">Your app password is stored encrypted and is never shown again. Disconnect any time to delete it.</p>
      <button className="btn btn-blue full" type="submit" disabled={busy}>{busy ? 'Connecting…' : 'Connect inbox'}</button>
      {msg && <p className={busy ? 'muted small' : 'error small'}>{msg}</p>}
    </form>
  );
}

function CustomerBox({ customer, onChanged }) {
  const [changing, setChanging] = useState(false);
  const [msg, setMsg] = useState('');
  const plan = customer.plan || {};
  const until = (t) => new Date(t * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const disconnect = async () => {
    if (!window.confirm('Disconnect ' + customer.inbox + '? Your saved app password is deleted.')) return;
    const res = await apiFetch('/api/account', { method: 'DELETE' });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j.ok) return setMsg(j.error || 'Could not disconnect. Try again.');
    onChanged && onChanged();
  };
  return (
    <div className="card" style={{ marginTop: 14 }}>
      <h3 style={{ marginTop: 0 }}>Your account</h3>
      <p className="small" style={{ margin: '4px 0' }}>Signed in as <strong>{customer.email}</strong></p>
      <p className="small" style={{ margin: '4px 0' }}>Inbox: <strong>{customer.inbox}</strong></p>
      <p className="small" style={{ margin: '4px 0' }}>
        Plan: <strong>{plan.plan || 'none'}</strong>
        {plan.status === 'trialing' && plan.trial_end ? ' (free trial until ' + until(plan.trial_end) + ')' : ''}
        {plan.cancel_at_period_end ? ' · set to cancel' : ''}
      </p>
      {changing ? (
        <ConnectInbox current={customer.inbox} onDone={() => { setChanging(false); onChanged && onChanged(); }} />
      ) : (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 8 }}>
          <button className="btn btn-blue" onClick={() => setChanging(true)}>Change inbox</button>
          <button className="link small" onClick={disconnect}>Disconnect inbox</button>
        </div>
      )}
      {msg && <p className="error small">{msg}</p>}
      <p className="muted small" style={{ marginTop: 10 }}>To change or cancel your plan, contact CashCow support.</p>
    </div>
  );
}

// ---------- your professions and languages ----------
function ProfessionPicker({ onboarding, onSaved }) {
  const [info, setInfo] = useState(null);
  const [profs, setProfs] = useState([]);
  const [langs, setLangs] = useState(['en']);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    (async () => {
      try {
        const res = await apiFetch('/api/settings', { cache: 'no-store' });
        const j = await res.json().catch(() => ({}));
        if (!res.ok || !j.ok) return setMsg(j.error || 'Could not load your settings.');
        setInfo(j);
        setProfs(j.settings.saved || !onboarding ? j.settings.professions : []);
        setLangs(j.settings.languages);
      } catch (e) {
        setMsg('Could not reach the app. Try again.');
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const toggle = (list, set, v) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const saveIt = async (e) => {
    e.preventDefault();
    if (!profs.length) return setMsg('Tick at least one profession.');
    if (!langs.length) return setMsg('Tick at least one language.');
    setBusy(true);
    setMsg('');
    try {
      const res = await apiFetch('/api/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ professions: profs, languages: langs }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok || !j.ok) throw new Error(j.error || 'Could not save. Try again.');
      setMsg(onboarding ? '' : 'Saved ✓');
      onSaved && onSaved(j.settings);
    } catch (err) {
      setMsg(String(err.message || err));
    } finally {
      setBusy(false);
    }
  };
  const box = { display: 'flex', gap: 8, alignItems: 'center', fontSize: 14, padding: '6px 0' };
  return (
    <form className="card" onSubmit={saveIt} style={{ marginBottom: 14, marginTop: onboarding ? 0 : 14 }}>
      <h2 style={{ marginTop: 0 }}>{onboarding ? 'What kind of business are you?' : 'Your profession and languages'}</h2>
      <p className="small muted">LeadReplyRadar learns what a real customer looks like for your trade, and spots leads in every language you tick.</p>
      {!info ? <p className="muted small">Loading…</p> : (
        <>
          {info.groups.map((g) => (
            <div key={g.name} style={{ marginBottom: 6 }}>
              <div className="small muted" style={{ fontWeight: 700, marginTop: 6 }}>{g.name}</div>
              {g.items.map((p) => (
                <label key={p.key} style={box}>
                  <input type="checkbox" checked={profs.includes(p.key)} onChange={() => toggle(profs, setProfs, p.key)} /> {p.label}
                </label>
              ))}
            </div>
          ))}
          <div className="small muted" style={{ fontWeight: 700, marginTop: 10 }}>Languages your customers write in</div>
          {Object.entries(info.languages).map(([k, name]) => (
            <label key={k} style={box}>
              <input type="checkbox" checked={langs.includes(k)} onChange={() => toggle(langs, setLangs, k)} /> {name}
            </label>
          ))}
        </>
      )}
      <button className="btn btn-blue full" type="submit" disabled={busy || !info}>{busy ? 'Saving…' : onboarding ? 'Next' : 'Save'}</button>
      {msg && <p className={msg.endsWith('✓') ? 'small' : 'error small'}>{msg}</p>}
    </form>
  );
}

// ---------- realtor: your title companies, lenders, lead sites and deal tools ----------
const VENDOR_KINDS = [
  ['portal', 'Lead site'],
  ['transaction', 'Work tool or supplier'],
  ['title', 'Title company'],
  ['lender', 'Lender'],
];
const KIND_NAME = Object.fromEntries(VENDOR_KINDS);

function VendorManager({ onboarding, onDone, onChanged, realtor = true }) {
  const [rows, setRows] = useState(null);
  const [title, setTitle] = useState('');
  const [lender, setLender] = useState('');
  const [kind, setKind] = useState('portal');
  const [domain, setDomain] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const loadRows = async () => {
    try {
      const res = await apiFetch('/api/vendors', { cache: 'no-store' });
      const j = await res.json().catch(() => ({}));
      if (res.ok && j.ok) setRows(j.domains || []);
      else setMsg(j.error || 'Could not load your list.');
    } catch (e) {
      setMsg('Could not reach the app. Try again.');
    }
  };
  useEffect(() => {
    if (!onboarding) loadRows();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const add = async (k, d) => {
    const res = await apiFetch('/api/vendors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: k, domain: d }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j.ok) throw new Error(j.error || 'Could not save. Try again.');
    return j.domain;
  };

  if (onboarding) {
    const saveBoth = async (e) => {
      e.preventDefault();
      setBusy(true);
      setMsg('');
      try {
        if (title.trim()) await add('title', title);
        if (lender.trim()) await add('lender', lender);
        onChanged && onChanged();
        onDone && onDone();
      } catch (err) {
        setMsg(String(err.message || err));
      } finally {
        setBusy(false);
      }
    };
    if (!realtor) {
      return (
        <form className="card" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setMsg(''); try { if (title.trim()) await add('transaction', title); onChanged && onChanged(); onDone && onDone(); } catch (err) { setMsg(String(err.message || err)); } finally { setBusy(false); } }} style={{ marginBottom: 14 }}>
          <h2 style={{ marginTop: 0 }}>One last step</h2>
          <p className="small">Add a supplier or partner you email often, so their emails are marked <b>Vendor</b> and never mixed up with new customers. The lead sites for your trade are already set.</p>
          <label className="small muted">Supplier or partner email or website</label>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="orders@yoursupplier.com" autoComplete="off" />
          <button className="btn btn-blue full" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save and finish'}</button>
          <button type="button" className="link small" onClick={onDone} style={{ marginTop: 8 }}>Skip for now</button>
          {msg && <p className="error small">{msg}</p>}
        </form>
      );
    }
    return (
      <form className="card" onSubmit={saveBoth} style={{ marginBottom: 14 }}>
        <h2 style={{ marginTop: 0 }}>One last step</h2>
        <p className="small">Add the title company and lender you work with, so their emails are marked <b>Vendor</b> and never mixed up with new leads. Zillow, Realtor.com, Redfin and DocuSign are already set.</p>
        <label className="small muted">Title company email or website</label>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="closings@yourtitleco.com" autoComplete="off" />
        <label className="small muted">Lender email or website</label>
        <input value={lender} onChange={(e) => setLender(e.target.value)} placeholder="loans@yourlender.com" autoComplete="off" />
        <button className="btn btn-blue full" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save and finish'}</button>
        <button type="button" className="link small" onClick={onDone} style={{ marginTop: 8 }}>Skip for now</button>
        {msg && <p className="error small">{msg}</p>}
      </form>
    );
  }

  const addOne = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    try {
      await add(kind, domain);
      setDomain('');
      await loadRows();
      onChanged && onChanged();
    } catch (err) {
      setMsg(String(err.message || err));
    } finally {
      setBusy(false);
    }
  };
  const remove = async (r) => {
    if (!window.confirm('Remove ' + r.domain + '?')) return;
    const res = await apiFetch('/api/vendors?id=' + encodeURIComponent(r.id), { method: 'DELETE' });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j.ok) return setMsg(j.error || 'Could not remove. Try again.');
    await loadRows();
    onChanged && onChanged();
  };
  return (
    <div className="card" style={{ marginTop: 14 }}>
      <h3 style={{ marginTop: 0 }}>Your lead sites, suppliers and partners</h3>
      <p className="muted small">Emails from these are labeled Vendor or Portal lead.</p>
      {rows === null ? (
        <p className="muted small">Loading…</p>
      ) : (
        VENDOR_KINDS.map(([k, name]) => {
          const list = rows.filter((r) => r.kind === k);
          return (
            <div key={k} style={{ marginBottom: 8 }}>
              <div className="small"><b>{name}</b>{list.length ? '' : <span className="muted"> · none yet</span>}</div>
              {list.map((r) => (
                <div key={r.id} className="small" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '2px 0' }}>
                  <span>{r.domain}</span>
                  <button className="link small" onClick={() => remove(r)} aria-label={'Remove ' + r.domain}>Remove</button>
                </div>
              ))}
            </div>
          );
        })
      )}
      <form onSubmit={addOne} style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 6 }}>
        <select value={kind} onChange={(e) => setKind(e.target.value)}>
          {VENDOR_KINDS.map(([k, name]) => (
            <option key={k} value={k}>{name}</option>
          ))}
        </select>
        <input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="Email address or website" autoComplete="off" required />
        <button className="btn btn-blue" type="submit" disabled={busy}>{busy ? 'Adding…' : 'Add ' + KIND_NAME[kind].toLowerCase()}</button>
      </form>
      {msg && <p className="error small">{msg}</p>}
    </div>
  );
}

// ---------- pieces ----------
function Radar({ dots }) {
  return (
    <div className="radar">
      <svg viewBox="0 0 200 200" className="radar-grid">
        {[90, 65, 40, 15].map((r) => (
          <circle key={r} cx="100" cy="100" r={r} />
        ))}
        <line x1="10" y1="100" x2="190" y2="100" />
        <line x1="100" y1="10" x2="100" y2="190" />
      </svg>
      <div className="sweep" />
      {dots.map((d) => (
        <span
          key={d.id}
          className={'blip ' + (d.score >= 80 ? 'blip-hot' : 'blip-normal')}
          style={{ left: d.x + '%', top: d.y + '%' }}
          title={d.subject}
        />
      ))}
    </div>
  );
}

function Tags({ tags }) {
  return (
    <div className="tags">
      {tags.map((t) => (
        <span key={t} className={'tag ' + (TAG_CLASS[t] || 'tag-q')}>
          {t}
        </span>
      ))}
    </div>
  );
}

// Sign-in token kept on this device, sent with every request (needed inside the CashCow Mail dashboard).
function getToken() {
  try {
    return localStorage.getItem('lrr_token') || '';
  } catch (e) {
    return '';
  }
}
function setToken(t) {
  try {
    if (t) localStorage.setItem('lrr_token', t);
    else localStorage.removeItem('lrr_token');
  } catch (e) {}
}
// ---------- customer accounts (CashCow sign-in, same accounts as PlateTrace) ----------
const SB_URL = 'https://wbugdujmydwmzemccbiy.supabase.co';
const SB_KEY = 'sb_publishable_4RYit1aVs5Egh3gJsx2bJA_m6Kje0ES';

function getCust() {
  try {
    return JSON.parse(localStorage.getItem('lrr_cust') || 'null');
  } catch (e) {
    return null;
  }
}
function setCust(sess) {
  try {
    if (sess) localStorage.setItem('lrr_cust', JSON.stringify(sess));
    else localStorage.removeItem('lrr_cust');
  } catch (e) {}
}
function keepSession(j) {
  const sess = {
    access_token: j.access_token,
    refresh_token: j.refresh_token,
    expires_at: j.expires_at || Math.floor(Date.now() / 1000) + (j.expires_in || 3600),
    email: (j.user && j.user.email) || '',
  };
  setCust(sess);
  return sess;
}
async function authCall(path, body, token) {
  const res = await fetch(SB_URL + '/auth/v1/' + path, {
    method: path === 'user' ? 'PUT' : 'POST',
    headers: { apikey: SB_KEY, 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify(body),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.msg || j.error_description || j.message || j.error || 'Something went wrong. Try again.');
  return j;
}
const custSignIn = async (email, password) => keepSession(await authCall('token?grant_type=password', { email, password }));
const custSignUp = (email, password) =>
  authCall('signup?redirect_to=' + encodeURIComponent(window.location.origin), { email, password });
const custForgot = (email) => authCall('recover?redirect_to=' + encodeURIComponent(window.location.origin), { email });
async function custToken() {
  let sess = getCust();
  if (!sess) return '';
  if (sess.expires_at - 60 < Date.now() / 1000) {
    try {
      sess = keepSession(await authCall('token?grant_type=refresh_token', { refresh_token: sess.refresh_token }));
    } catch (e) {
      setCust(null);
      return '';
    }
  }
  return sess.access_token;
}

// Sample inbox for visitors from the landing page (no account needed).
let sampleMode = false;

async function apiFetch(url, opts = {}) {
  const t = getToken();
  const c = t ? '' : await custToken();
  return fetch(url, {
    ...opts,
    credentials: 'same-origin',
    headers: { ...(opts.headers || {}), ...(t ? { 'x-lrr-auth': t } : {}), ...(c ? { 'x-lrr-user': c } : {}) },
  });
}

function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).then(() => true);
  } catch (e) {}
  try {
    const t = document.createElement('textarea');
    t.value = text;
    document.body.appendChild(t);
    t.select();
    document.execCommand('copy');
    document.body.removeChild(t);
    return Promise.resolve(true);
  } catch (e) {
    return Promise.resolve(false);
  }
}

function AiBox({ m, aiOn, busy, onDraft }) {
  const [copied, setCopied] = useState('');
  const ai = m.ai;
  const aiDraft = (ai && ai.draft) || '';
  const [text, setText] = useState(aiDraft);
  const [sending, setSending] = useState(false);
  const [sentTo, setSentTo] = useState('');
  const [sendErr, setSendErr] = useState('');
  useEffect(() => {
    setText(aiDraft);
  }, [aiDraft]);
  if (!aiOn && !ai) return null;
  const drafting = busy === 'draft:' + m.id;
  const scam = (m.tags || []).includes('Check sender');
  const toAddr = m.fromAddress || '';
  const fromAddr = m.account && m.account !== 'demo' ? m.account : 'your mailbox';
  const sendNow = async () => {
    if (sending || sentTo) return;
    const body = String(text || '').trim();
    if (!body) {
      setSendErr('The reply is empty.');
      return;
    }
    if (!window.confirm('Send this reply now?\n\nTo: ' + toAddr + '\nFrom: ' + fromAddr + '\n\nThis cannot be undone.')) return;
    setSending(true);
    setSendErr('');
    try {
      const res = await apiFetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'send', id: m.id, text: body }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok || !j.ok) setSendErr(j.error || 'Could not send. Try again.');
      else setSentTo(j.to || toAddr);
    } catch (e) {
      setSendErr('Could not reach the app. Try again.');
    } finally {
      setSending(false);
    }
  };
  const copyAndOpen = () =>
    copyText(text).then((ok) => {
      setCopied(ok ? 'open' : '');
      if (m.link) window.open(m.link, '_blank', 'noopener');
    });
  return (
    <div className="card note small" onClick={(e) => e.stopPropagation()} style={{ margin: '8px 0' }}>
      {ai ? (
        <>
          <b>AI: {AI_LABEL[ai.category]}</b>
          {ai.summary && <p style={{ margin: '6px 0' }}>{ai.summary}</p>}
          {ai.why && <p className="muted" style={{ margin: '6px 0' }}>Why: {ai.why}</p>}
        </>
      ) : (
        <b>AI has not read this email yet.</b>
      )}
      {ai && ai.draft && (
        <>
          <p className="muted" style={{ margin: '8px 0 4px' }}>{sentTo ? 'Sent to ' + sentTo + ':' : 'Draft reply (not sent yet, you can edit it):'}</p>
          <textarea
            readOnly={Boolean(sentTo)}
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={Math.min(12, text.split('\n').length + 2)}
            style={{ width: '100%', boxSizing: 'border-box', fontSize: 14, padding: 8, borderRadius: 8, background: 'transparent', color: 'inherit', border: '1px solid var(--border)' }}
          />
        </>
      )}
      {aiOn && !scam && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
          <button className="btn btn-blue" disabled={Boolean(busy)} onClick={() => onDraft(m.id)}>
            {drafting ? 'Writing…' : ai && ai.draft ? 'Redo draft' : 'Draft reply'}
          </button>
          {ai && ai.draft && (
            <button className="btn btn-orange" disabled={sending || Boolean(sentTo)} onClick={sendNow}>
              {sentTo ? 'Sent' : sending ? 'Sending…' : 'Send'}
            </button>
          )}
          {ai && ai.draft && (
            <button className="btn btn-blue" onClick={() => copyText(text).then((ok) => setCopied(ok ? 'copy' : ''))}>
              {copied === 'copy' ? 'Copied' : 'Copy reply'}
            </button>
          )}
          {ai && ai.draft && m.link && (
            <button className="btn btn-orange" onClick={copyAndOpen}>
              {copied === 'open' ? 'Copied, Gmail opened' : 'Copy & open Gmail'}
            </button>
          )}
        </div>
      )}
      {sendErr && <p style={{ margin: '6px 0 0', color: '#d33' }}>{sendErr}</p>}
      {ai && ai.draft && !sentTo && !scam && (
        <p className="muted" style={{ margin: '6px 0 0' }}>Send asks you first, then sends from {fromAddr} to {toAddr}.</p>
      )}
    </div>
  );
}

// ---------- realtor helpers ----------
const isLead = (m) => Boolean(m.realtor && (m.realtor.category === 'direct_lead' || m.realtor.category === 'portal_lead'));
// "Hot": a lead worth answering now (rings the bell). Scam emails never count.
const isHot = (m) => (m.realtor ? isLead(m) && m.realtor.intent >= 70 : m.score >= 80);
const isShowing = (m) => m.tags.includes('Meeting') || Boolean(m.realtor && (m.realtor.tags || []).some((t) => t === 'intent:showing' || t === 'intent:scheduling'));
const REALTOR_RANK = { direct_lead: 0, portal_lead: 1, vendor: 2, other: 3, threat: 4 };

// Realtor label: what kind of email this is, with the lead (intent) score.
const REALTOR_LABELS = {
  direct_lead: 'Direct lead',
  portal_lead: 'Portal lead',
  vendor: 'Vendor',
  threat: '⚠ Threat',
  other: 'Other',
};
function RealtorLabel({ r }) {
  if (!r || !REALTOR_LABELS[r.category]) return null;
  const showIntent = r.category === 'direct_lead' || r.category === 'portal_lead';
  return (
    <span
      className={'rl rl-' + r.category}
      title={'Lead score ' + r.intent + ' · Scam risk ' + r.threat}
    >
      {REALTOR_LABELS[r.category]}
      {showIntent ? ' · ' + r.intent : ''}
      {r.language && r.language !== 'en' ? ' · ' + ({ es: '🇲🇽 ES', fr: '🇫🇷 FR', pt: '🇧🇷 PT', zh: '🇨🇳 中文', ko: '🇰🇷 한국어' }[r.language] || r.language) : ''}
    </span>
  );
}

function MailCard({ m, open, onOpen, aiOn, busy, onDraft }) {
  return (
    <div className={'card mail' + (isHot(m) ? ' mail-hot' : '')} onClick={() => onOpen(m.id)}>
      <div className="mail-top">
        <div className="avatar">{initials(m.fromName)}</div>
        <div className="mail-main">
          <div className="mail-name">
            {m.unread && <span className="dot-unread" />}
            {m.fromName}
            {m.company ? <span className="muted"> · {m.company}</span> : null}
          </div>
          <div className="mail-subj">{m.subject}</div>
          {!open && <div className="muted small clamp">{m.preview}</div>}
        </div>
        <div className="mail-side">
          <span className={'score ' + scoreClass(m.score)}>Score {m.score}</span>
          <RealtorLabel r={m.realtor} />
          <span className="muted small">{ago(m.date)}</span>
        </div>
      </div>
      <Tags tags={[...(m.ai ? [AI_LABEL[m.ai.category]] : []), ...m.tags, ...(m.inBrevo ? ['In Brevo'] : [])]} />
      {open && (
        <div className="mail-open">
          <p className="small">{m.preview}{m.preview && m.preview.length >= 160 ? '…' : ''}</p>
          <AiBox m={m} aiOn={aiOn} busy={busy} onDraft={onDraft} />
          <p className="muted small">From: {m.fromAddress}{m.account && m.account !== 'demo' ? ' · To: ' + m.account : ''}</p>
          {m.reasons && m.reasons.length > 0 && (
            <ul className="reasons small">
              {m.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          )}
          {m.link && (
            <a className="btn btn-orange" href={m.link} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
              Open in Gmail
            </a>
          )}
        </div>
      )}
    </div>
  );
}

function BarChart({ days }) {
  const max = Math.max(1, ...days.map((d) => d.count));
  const best = days.reduce((a, b) => (b.count > a.count ? b : a), days[0]);
  return (
    <div>
      <div className="bars">
        {days.map((d) => (
          <div key={d.key} className="bar-col">
            <span className="bar-num">{d.count}</span>
            <div className="bar-track">
              <div
                className={'bar ' + (d.key === best.key && best.count > 0 ? 'bar-best' : '')}
                style={{ height: (d.count / max) * 100 + '%' }}
              />
              {d.hot > 0 && <div className="bar-hot" style={{ height: (d.hot / max) * 100 + '%' }} />}
            </div>
            <span className="muted small">{d.label}</span>
          </div>
        ))}
      </div>
      {best.count > 0 && (
        <p className="insight">
          {best.label} was your busiest day with {best.count} emails.
        </p>
      )}
    </div>
  );
}

// ---------- page ----------
export default function Home() {
  const [tab, setTabState] = useState('radar');
  // Each tab is a step in the phone's history, so the back button goes to the last tab
  // instead of closing the app.
  const tabRef = useRef('radar');
  // True when the inbox was opened from one of the AI tool tiles, so it shows a Back button.
  const [fromTool, setFromTool] = useState(false);
  const setTab = useCallback((t) => {
    if (t !== 'inbox') setFromTool(false);
    if (tabRef.current !== t) {
      try {
        // Keep Next.js's own history data (__NA and the route tree) on every entry.
        // Without it, Next.js reloads the whole page when you press back.
        const st = { ...(window.history.state || {}), lrrTab: t };
        delete st.lrrTool;
        window.history.pushState(st, '');
      } catch (e) {}
    }
    tabRef.current = t;
    setTabState(t);
  }, []);
  useEffect(() => {
    const onPop = (e) => {
      const t = (e.state && e.state.lrrTab) || 'radar';
      if (t !== 'inbox') setFromTool(false);
      tabRef.current = t;
      setTabState(t);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  // Pointer to the Tutorial button. Shows until the person opens the tutorial once.
  const [tutorialHint, setTutorialHint] = useState(false);
  useEffect(() => {
    try {
      if (!localStorage.getItem('lrr-tutorial-seen')) setTutorialHint(true);
    } catch (e) {
      setTutorialHint(true);
    }
  }, []);
  const openedTutorial = () => {
    setTutorialHint(false);
    try {
      localStorage.setItem('lrr-tutorial-seen', '1');
    } catch (e) {}
  };
  const [data, setData] = useState(null);
  const [needLogin, setNeedLogin] = useState(false);
  // Customers: 'plan' = needs a plan, 'connect' = needs to connect an inbox, 'billing' = plan check failed.
  const [custGate, setCustGate] = useState(null);
  const [loginMode, setLoginMode] = useState('in'); // in | up | forgot | reset | owner
  const [loginEmail, setLoginEmail] = useState('');
  const [loginNote, setLoginNote] = useState('');
  const [resetToken, setResetToken] = useState('');
  // The owner sign-in link shows only at leadreplyradar.onrender.com/?owner
  const [ownerLink, setOwnerLink] = useState(false);
  // New visitors see the landing page before the sign-in form.
  const [showLanding, setShowLanding] = useState(true);
  // Realtor onboarding (add title company and lender) shows once per account.
  const [onboarded, setOnboarded] = useState(true);
  useEffect(() => {
    try {
      setOwnerLink(new URLSearchParams(window.location.search).has('owner'));
    } catch (e) {}
  }, []);
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [filter, setFilter] = useState('All');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState(null);
  const [soundOn, setSoundOn] = useState(false);
  const [soundCheck, setSoundCheck] = useState('');
  const [paused, setPaused] = useState(false);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [acked, setAcked] = useState([]);
  const [newHot, setNewHot] = useState([]);
  const [loading, setLoading] = useState(false);
  const [aiBusy, setAiBusy] = useState('');
  const [aiMsg, setAiMsg] = useState('');
  const [brief, setBrief] = useState(null);
  const known = useRef(null);

  useEffect(() => {
    setSettings({ ...DEFAULT_SETTINGS, ...load('lrr_settings', {}) });
    setAcked(load('lrr_acked', []));
    known.current = load('lrr_known', null);
  }, []);

  useEffect(() => {
    beepVol = typeof settings.volume === 'number' ? settings.volume : 0.6;
  }, [settings.volume]);

  // Volume button: Loud -> Low -> Off -> Loud. Plays a test beep so you can hear it.
  const cycleVolume = () => {
    const v = typeof settings.volume === 'number' ? settings.volume : 0.6;
    const next = v >= 0.6 ? 0.25 : v > 0 ? 0 : 0.6;
    beepVol = next;
    updateSettings({ volume: next });
    try {
      setSoundOn(true);
      beep(1); // inside the tap, so the phone allows it
    } catch (e) {}
  };

  const updateSettings = (patch) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    save('lrr_settings', next);
  };

  const fetchMail = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch(sampleMode ? '/api/mail?demo=1' : '/api/mail', { cache: 'no-store' });
      if (res.status === 401) {
        const j = await res.json().catch(() => ({}));
        if (j.customer) setCust(null);
        setNeedLogin(true);
        return;
      }
      if (res.status === 402 || res.status === 409 || res.status === 503) {
        const j = await res.json().catch(() => ({}));
        setNeedLogin(false);
        setCustGate({ kind: res.status === 402 ? 'plan' : res.status === 409 ? 'connect' : 'billing', ...j });
        return;
      }
      const json = await res.json();
      setNeedLogin(false);
      setCustGate(null);
      setData(json);

      // Find emails we haven't seen before.
      const ids = (json.items || []).map((m) => m.id);
      if (known.current === null) {
        known.current = ids; // first visit: no beep for old mail
      } else {
        const fresh = (json.items || []).filter((m) => !known.current.includes(m.id));
        if (fresh.length) {
          const hot = fresh.filter(isHot);
          if (hot.length) setNewHot((prev) => [...new Set([...prev, ...hot.map((m) => m.id)])]);
          if (settings.beepAll || hot.length) {
            const rounds = hot.length ? 3 : 2; // urgent: 3 rounds of 4 beeps; other new mail: 2 rounds
            const rang = beep(4);
            if (rang) for (let r = 1; r < rounds; r++) setTimeout(() => beep(4), r * 1800);
            if (!rang) {
              // Sound is still locked: show the orange "Turn on sound" button and buzz the phone.
              setSoundOn(false);
              if (navigator.vibrate) navigator.vibrate(hot.length ? [300, 150, 300, 150, 300] : 300);
            }
          }
          if (settings.popups && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            const top = hot[0] || fresh[0];
            new Notification((hot.length ? 'Urgent email: ' : 'New email: ') + top.fromName, { body: top.subject });
          }
        }
        known.current = [...new Set([...known.current, ...ids])].slice(-1000);
      }
      save('lrr_known', known.current);
    } catch (e) {
      // Show the problem instead of staying on Loading.
      setData((prev) => prev || { mode: 'live', items: [], accounts: [], error: 'Could not reach your mail yet. Pull down to refresh in a minute.' });
    } finally {
      setLoading(false);
    }
  }, [settings.beepAll, settings.popups]);

  useEffect(() => {
    fetchMail();
  }, [fetchMail]);

  useEffect(() => {
    if (paused) return undefined;
    const t = setInterval(fetchMail, POLL_MS);
    return () => clearInterval(t);
  }, [fetchMail, paused]);

  // Keep beeping for urgent mail until you look at it.
  const waiting = newHot.filter((id) => !acked.includes(id));
  useEffect(() => {
    if (!soundOn || !settings.repeatHot || waiting.length === 0) return undefined;
    const t = setInterval(() => beep(3), REPEAT_MS);
    return () => clearInterval(t);
  }, [soundOn, settings.repeatHot, waiting.length]);

  const acknowledge = (ids) => {
    const next = [...new Set([...acked, ...ids])].slice(-1000);
    setAcked(next);
    save('lrr_acked', next);
  };

  const openMail = (id) => {
    setOpenId(openId === id ? null : id);
    acknowledge([id]);
  };

  const goInbox = () => {
    setTab('inbox');
    acknowledge(newHot);
  };

  const turnOnSound = () => {
    try {
      setSoundOn(true);
      beep(1); // inside the tap, so the phone allows it
    } catch (e) {}
  };

  // Browsers only allow sound after you touch the page. Unlock it on the
  // first tap, click or key press anywhere, so new mail can ring without
  // pressing the button. Wake it again when you come back to this tab.
  useEffect(() => {
    const unlock = () => {
      try {
        audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state !== 'running') Promise.resolve(audioCtx.resume()).catch(() => {});
        beepClip();
        setSoundOn(true);
      } catch (e) {}
    };
    const wake = () => {
      if (document.visibilityState === 'visible' && audioCtx && audioCtx.state !== 'running') {
        audioCtx.resume().catch(() => {});
      }
    };
    window.addEventListener('pointerup', unlock, true);
    window.addEventListener('keydown', unlock, true);
    window.addEventListener('touchend', unlock, true);
    window.addEventListener('click', unlock, true);
    document.addEventListener('visibilitychange', wake);
    return () => {
      window.removeEventListener('pointerup', unlock, true);
      window.removeEventListener('keydown', unlock, true);
      window.removeEventListener('touchend', unlock, true);
      window.removeEventListener('click', unlock, true);
      document.removeEventListener('visibilitychange', wake);
    };
  }, []);

  const askPopups = async () => {
    if (typeof Notification === 'undefined') return;
    const p = await Notification.requestPermission();
    updateSettings({ popups: p === 'granted' });
  };

  const login = async (e) => {
    e.preventDefault();
    setLoginError('');
    const res = await apiFetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    if (res.ok) {
      const j = await res.json().catch(() => ({}));
      setToken(j.token || '');
      setCust(null);
      setPassword('');
      known.current = null;
      fetchMail();
    } else {
      const j = await res.json().catch(() => ({}));
      setLoginError(j.error || 'Could not sign in.');
    }
  };

  // One-click AI buttons. Sending happens only from the Send button on one email.
  const runAi = async (action, id) => {
    if (aiBusy) return;
    setAiBusy(action === 'draft' ? 'draft:' + id : action);
    setAiMsg('');
    try {
      const res = await apiFetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, id }),
      });
      const j = await res.json().catch(() => ({}));
      if (res.status === 401) {
        setNeedLogin(true);
        return;
      }
      if (!res.ok || !j.ok) {
        setAiMsg(j.error || 'The AI could not do that just now. Try again.');
        return;
      }
      if (action === 'draft') {
        setData((prev) => (prev ? { ...prev, items: prev.items.map((x) => (x.id === j.id ? { ...x, ai: j.ai } : x)) } : prev));
      }
      if (action === 'sort') {
        setAiMsg('Sorted ' + j.sorted + ' email' + (j.sorted === 1 ? '' : 's') + '.' + (j.left ? ' ' + j.left + ' left, tap again.' : ''));
        await fetchMail();
      }
      if (action === 'brief') setBrief(j.brief);
    } catch (e) {
      setAiMsg('Could not reach the app. Try again.');
    } finally {
      setAiBusy('');
    }
  };

  const showTopic = (name) => {
    setFilter(name);
    setOpenId(null);
    goInbox();
    setFromTool(true);
  };
  // Back from the inbox to the Tools page, the same as the phone's back button.
  const backToTools = () => {
    setFromTool(false);
    try {
      if (window.history.state && window.history.state.lrrTab === 'inbox') {
        window.history.back();
        return;
      }
    } catch (e) {}
    setTab('tools');
  };

  const logout = async () => {
    if (getToken()) await apiFetch('/api/login', { method: 'DELETE' });
    setToken('');
    setCust(null);
    setData(null);
    setCustGate(null);
    known.current = null;
    sampleMode = false;
    setLoginMode('in');
    setShowLanding(true);
    setNeedLogin(true);
  };

  // Customer sign in, sign up and password reset.
  const custSubmit = async (e) => {
    e.preventDefault();
    setLoginError('');
    setLoginNote('');
    const email = loginEmail.trim().toLowerCase();
    try {
      if (loginMode === 'forgot') {
        await custForgot(email);
        setLoginNote('Check your email for a link to set a new password.');
        return;
      }
      if (loginMode === 'reset') {
        if (password.length < 8) throw new Error('Use at least 8 characters.');
        await authCall('user', { password }, resetToken);
        setLoginNote('Password changed. Sign in with your new password.');
        setLoginMode('in');
        setPassword('');
        return;
      }
      if (password.length < 8) throw new Error('Use at least 8 characters for your password.');
      if (loginMode === 'up') {
        const j = await custSignUp(email, password);
        // Same CashCow account for every app: if this email already has one,
        // Supabase sends no new email (identities comes back empty). Sign in instead.
        const ident = Array.isArray(j.identities) ? j.identities : j.user && Array.isArray(j.user.identities) ? j.user.identities : null;
        if (j.access_token) keepSession(j);
        else if (ident && ident.length === 0) {
          try {
            await custSignIn(email, password);
          } catch (err) {
            setLoginMode('in');
            setPassword('');
            throw new Error('This email already has a CashCow account, so no new email was sent. Sign in with your password, or tap Forgot password.');
          }
        } else {
          setLoginNote('Almost done: open the email we just sent and tap the link, then sign in here.');
          setLoginMode('in');
          setPassword('');
          return;
        }
      } else {
        await custSignIn(email, password);
      }
      setToken('');
      setPassword('');
      known.current = null;
      fetchMail();
    } catch (err) {
      setLoginError(String(err.message || err));
    }
  };

  // Links from CashCow emails (confirm account, reset password) land here with a token in the address.
  useEffect(() => {
    try {
      const h = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      if (!h.get('access_token')) return;
      window.history.replaceState(window.history.state, '', window.location.pathname);
      if (h.get('type') === 'recovery') {
        setResetToken(h.get('access_token'));
        setLoginMode('reset');
        setNeedLogin(true);
        return;
      }
      keepSession({
        access_token: h.get('access_token'),
        refresh_token: h.get('refresh_token'),
        expires_at: Number(h.get('expires_at')) || undefined,
        expires_in: Number(h.get('expires_in')) || 3600,
      });
      setToken('');
      fetchMail();
    } catch (e) {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const custEmail = data && data.customer ? data.customer.email : '';
  useEffect(() => {
    if (custEmail) setOnboarded(Boolean(load('lrr_onboarded_' + custEmail, false)));
  }, [custEmail]);
  const items = (data && data.items) || [];
  const aiOn = Boolean(data && data.ai && data.ai.on);
  const todayPlan = brief || (data && data.brief) || null;

  const sorted = useMemo(
    () =>
      [...items].sort((a, b) => {
        const au = a.tags.includes('Unsubscribe') || (a.ai && a.ai.category === 'noise') ? 1 : 0;
        const bu = b.tags.includes('Unsubscribe') || (b.ai && b.ai.category === 'noise') ? 1 : 0;
        if (au !== bu) return au - bu;
        const ar = a.realtor ? REALTOR_RANK[a.realtor.category] ?? 3 : 3;
        const br = b.realtor ? REALTOR_RANK[b.realtor.category] ?? 3 : 3;
        if (ar !== br) return ar - br;
        if (a.realtor && b.realtor && a.realtor.intent !== b.realtor.intent) return b.realtor.intent - a.realtor.intent;
        return b.score - a.score || new Date(b.date) - new Date(a.date);
      }),
    [items]
  );

  const shown = sorted.filter((m) => {
    if (filter === 'Hot' && !isHot(m)) return false;
    if (filter === 'Leads' && !isLead(m)) return false;
    if (filter === 'Showings' && !isShowing(m)) return false;
    if (filter === 'Vendors' && !(m.realtor && m.realtor.category === 'vendor')) return false;
    if (filter === 'Scams' && !(m.realtor && m.realtor.category === 'threat')) return false;
    if (TOPIC_FILTER[filter]) {
      if (!m.ai || !TOPIC_FILTER[filter].includes(m.ai.topic)) return false;
    } else if (AI_FILTER[filter]) {
      if (!m.ai || m.ai.category !== AI_FILTER[filter]) return false;
    } else if (!['All', 'Hot', 'Leads', 'Showings', 'Vendors', 'Scams'].includes(filter) && !m.tags.includes(filter)) return false;
    if (query) {
      const q = query.toLowerCase();
      return (m.fromName + ' ' + m.subject + ' ' + m.preview + ' ' + (m.company || '')).toLowerCase().includes(q);
    }
    return true;
  });

  const stats = useMemo(() => {
    const hot = items.filter(isHot);
    return {
      total: items.length,
      hot: hot.length,
      leads: items.filter(isLead).length,
      scams: items.filter((m) => m.realtor && m.realtor.category === 'threat').length,
      meetings: items.filter(isShowing).length,
      needReply: items.filter((m) => isHot(m) || m.tags.includes('Question')).length,
      unread: items.filter((m) => m.unread).length,
      hotUnread: hot.filter((m) => m.unread).length,
      decide: items.filter((m) => m.ai && m.ai.category === 'decision').length,
      drafts: items.filter((m) => m.ai && m.ai.draft).length,
      noise: items.filter((m) => m.ai && m.ai.category === 'noise').length,
      aiSorted: items.filter((m) => m.ai).length,
    };
  }, [items]);

  const days = useMemo(() => {
    const out = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      out.push({ key: d.toDateString(), label: d.toLocaleDateString('en-US', { weekday: 'short' }), count: 0, hot: 0 });
    }
    items.forEach((m) => {
      const day = out.find((x) => x.key === new Date(m.date).toDateString());
      if (day) {
        day.count++;
        if (isHot(m)) day.hot++;
      }
    });
    return out;
  }, [items]);

  const dots = useMemo(
    () =>
      items.slice(0, 24).map((m, i) => {
        const angle = (i * 137.5 * Math.PI) / 180;
        const r = 12 + (100 - m.score) * 0.32;
        return { id: m.id, subject: m.subject, score: m.score, x: 50 + Math.cos(angle) * r, y: 50 + Math.sin(angle) * r };
      }),
    [items]
  );

  if (needLogin && loginMode === 'owner') {
    return (
      <main className="wrap center">
        <form className="card login" onSubmit={login}>
          <h1>LeadReplyRadar</h1>
          <p className="muted">Owner sign in: enter your dashboard password.</p>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" autoFocus />
          {loginError && <p className="error small">{loginError}</p>}
          <button className="btn btn-orange" type="submit">Sign in</button>
          <button type="button" className="link small" onClick={() => { setLoginError(''); setLoginMode('in'); }}>Customer sign in</button>
        </form>
      </main>
    );
  }

  if (needLogin && showLanding && loginMode === 'in' && !ownerLink) {
    return (
      <Landing
        onTrial={() => { setShowLanding(false); setLoginError(''); setLoginNote(''); setLoginMode('up'); }}
        onSignIn={() => { setShowLanding(false); setLoginError(''); setLoginNote(''); setLoginMode('in'); }}
        onSample={() => { sampleMode = true; known.current = null; setShowLanding(false); setNeedLogin(false); fetchMail(); }}
      />
    );
  }

  if (needLogin) {
    const titles = { in: 'Sign in', up: 'Create your account', forgot: 'Reset your password', reset: 'Set a new password' };
    const go = (m) => { setLoginError(''); setLoginNote(''); setLoginMode(m); };
    return (
      <main className="wrap center">
        <form className="card login" onSubmit={custSubmit}>
          <h1 style={{ margin: 0 }}>LeadReplyRadar</h1>
          <p className="muted" style={{ margin: 0 }}>{titles[loginMode]}</p>
          {loginMode !== 'reset' && (
            <input type="email" value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} placeholder="Email" autoComplete="email" required />
          )}
          {loginMode !== 'forgot' && (
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={loginMode === 'in' ? 'Password' : 'New password (8+ characters)'}
              autoComplete={loginMode === 'in' ? 'current-password' : 'new-password'}
              required
            />
          )}
          {loginError && <p className="error small" style={{ margin: 0 }}>{loginError}</p>}
          {loginNote && <p className="small" style={{ margin: 0, color: '#3ccf8e' }}>{loginNote}</p>}
          <button className="btn btn-orange" type="submit">
            {loginMode === 'in' ? 'Sign in' : loginMode === 'up' ? 'Start my free trial' : loginMode === 'forgot' ? 'Send reset link' : 'Save password'}
          </button>
          <p className="small muted" style={{ margin: 0, textAlign: 'center' }}>
            {loginMode === 'in' ? (
              <>
                New here? <button type="button" className="link small" onClick={() => go('up')}>Create an account</button>
                {' · '}
                <button type="button" className="link small" onClick={() => go('forgot')}>Forgot password?</button>
              </>
            ) : (
              <>
                {loginMode === 'up' ? 'Have an account? ' : ''}
                <button type="button" className="link small" onClick={() => go('in')}>Back to sign in</button>
              </>
            )}
          </p>
          {ownerLink && (
            <button type="button" className="link small" style={{ opacity: 0.6 }} onClick={() => { setPassword(''); go('owner'); }}>Owner sign in</button>
          )}
          {!ownerLink && loginMode !== 'reset' && (
            <button type="button" className="link small" onClick={() => { go('in'); setShowLanding(true); }}>← About LeadReplyRadar</button>
          )}
        </form>
      </main>
    );
  }

  if (custGate) {
    return (
      <main className="wrap">
        <header className="topbar">
          <div>
            <h1>LeadReplyRadar</h1>
            <span className="muted small">{custGate.email || ''}</span>
          </div>
          <button className="link small" onClick={logout}>Sign out</button>
        </header>
        {custGate.kind === 'plan' && (
          <>
            <div className="card">
              <h2 style={{ marginTop: 0 }}>Pick a plan to start</h2>
              <p className="small">Every plan begins with a 14-day free trial. Checkout asks for a card, but nothing is charged for 14 days. Use <strong>{custGate.email}</strong> at checkout so the plan is linked to this account.</p>
              <button className="btn btn-blue full" onClick={fetchMail}>I've subscribed, check again</button>
              {custGate.message && <p className="muted small">{custGate.message}</p>}
            </div>
            <Plans email={custGate.email} />
          </>
        )}
        {custGate.kind === 'connect' && <ConnectInbox onDone={fetchMail} />}
        {custGate.kind === 'billing' && (
          <div className="card">
            <p>{custGate.message || "We couldn't check your plan just now."}</p>
            <button className="btn btn-blue full" onClick={fetchMail}>Try again</button>
          </div>
        )}
      </main>
    );
  }

  return (
    <main className="wrap">
      <header className="topbar">
        <div>
          <h1>LeadReplyRadar</h1>
          <span className="muted small">
            {data ? (data.mode === 'demo' ? 'Sample data' : 'Live') : 'Loading'}
            {data && data.checkedAt ? ' · checked ' + new Date(data.checkedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : ''}
            {paused ? ' · paused' : ''}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <style>{'@keyframes lrrPoint{0%,100%{transform:translateX(0)}50%{transform:translateX(6px)}}'}</style>
          {tutorialHint && (
            <span
              aria-hidden="true"
              style={{ color: '#D4A94D', fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap', display: 'inline-block', animation: 'lrrPoint 1s ease-in-out infinite' }}
            >
              New! 👉
            </span>
          )}
          <a
            href="/preview.html"
            target="_blank"
            rel="noopener noreferrer"
            onClick={openedTutorial}
            className="unread-pill"
            style={{
              background: 'rgba(212,169,77,.18)',
              color: '#D4A94D',
              textDecoration: 'none',
              whiteSpace: 'nowrap',
              boxShadow: tutorialHint ? '0 0 0 2px #D4A94D' : 'none',
            }}
            title="Watch the tutorial: every feature, with Pause, Back and Next"
          >
            ▶ Tutorial
          </a>
          <span className="unread-pill">{stats.unread} unread</span>
        </div>
      </header>

      {!soundOn && (
        <button className="btn btn-orange full" onClick={turnOnSound}>
          🔔 Turn on sound alerts
        </button>
      )}

      {waiting.length > 0 && (
        <button className="alert-banner" onClick={goInbox}>
          {waiting.length} urgent email{waiting.length > 1 ? 's' : ''} need{waiting.length > 1 ? '' : 's'} you. Tap to view.
        </button>
      )}

      {data && data.mode === 'demo' && data.sample && (
        <div className="card note small">
          <p style={{ marginTop: 0 }}>This is a sample inbox. Your own leads show up here once you connect your email.</p>
          <button
            className="btn btn-orange full"
            style={{ marginBottom: 0 }}
            onClick={() => { sampleMode = false; setData(null); setLoginError(''); setLoginNote(''); setLoginMode('up'); setShowLanding(false); setNeedLogin(true); }}
          >
            Start my 14-day free trial
          </button>
        </div>
      )}
      {data && data.mode === 'demo' && !data.sample && (
        <div className="card note small">
          Showing sample emails. {data.setup}
        </div>
      )}

      {aiMsg && (
        <button className="card note small" style={{ width: '100%', textAlign: 'left' }} onClick={() => setAiMsg('')}>
          {aiMsg} <span className="muted">(tap to close)</span>
        </button>
      )}

      {data && data.error && (
        <div className="card note error small">{data.error}</div>
      )}

      {data && data.accounts && data.accounts.some((a) => !a.ok) && (
        <div className="card note error small">
          {data.accounts
            .filter((a) => !a.ok)
            .map((a) => 'Could not read ' + a.user + ': ' + a.error)
            .join(' · ')}
        </div>
      )}

      {tab === 'radar' && (
        <section>
          {data && data.customer && !onboarded && !(data.customer.settings && data.customer.settings.saved) && (
            <ProfessionPicker onboarding onSaved={() => fetchMail()} />
          )}
          {data && data.customer && !onboarded && data.customer.settings && data.customer.settings.saved && (
            <VendorManager
              onboarding
              realtor={(data.customer.settings.professions || []).includes('realtor')}
              onChanged={fetchMail}
              onDone={() => {
                setOnboarded(true);
                save('lrr_onboarded_' + data.customer.email, true);
              }}
            />
          )}
          <Radar dots={dots} />
          {aiOn && (
            <div className="card note small">
              <b>AI Inbox Assistant</b>
              <p style={{ margin: '6px 0 0' }}>
                {stats.aiSorted === 0
                  ? 'Sorting your emails now. Check back in a minute.'
                  : stats.decide + ' need your decision · ' + stats.drafts + ' reply drafts ready · ' + stats.noise + ' noise moved down'}
              </p>
              {stats.aiSorted > 0 && (
                <button className="link small" onClick={() => { setFilter('Decide'); goInbox(); }}>See what needs you</button>
              )}
            </div>
          )}
          <div className="grid2">
            <div className="card metric"><b>{stats.total}</b><span>Emails this week</span></div>
            <div className="card metric"><b className="orange">{stats.leads}</b><span>New leads</span></div>
            <div className="card metric"><b>{stats.meetings}</b><span>Showings asked</span></div>
            <div className="card metric"><b className="green">{stats.scams}</b><span>Scam warnings</span></div>
          </div>
          <div className="section-head">
            <h2>Leads to answer first</h2>
            <button className="link" onClick={goInbox}>See all</button>
          </div>
          {sorted.slice(0, 3).map((m) => (
            <MailCard key={m.id} m={m} open={openId === m.id} onOpen={openMail} aiOn={aiOn} busy={aiBusy} onDraft={(id) => runAi('draft', id)} />
          ))}
        </section>
      )}

      {tab === 'inbox' && (
        <section>
          {fromTool && (
            <button className="btn btn-blue full" onClick={backToTools} style={{ marginBottom: 10 }}>
              ← Back to all tools
            </button>
          )}
          <div className="toolbar">
            <button className="icon-btn" onClick={fetchMail} title="Refresh">{loading ? '…' : '↻'}</button>
            <button className="icon-btn" onClick={cycleVolume} title="Beep volume: tap to change">{(settings.volume ?? 0.6) >= 0.6 ? '🔊' : (settings.volume ?? 0.6) > 0 ? '🔉' : '🔇'}</button>
            <input className="search" placeholder="Search emails" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          {aiOn && (
            <button className="btn btn-orange full" disabled={Boolean(aiBusy)} onClick={() => runAi('sort')} style={{ marginBottom: 8 }}>
              {aiBusy === 'sort' ? 'Sorting…' : 'Sort my inbox with AI'}
            </button>
          )}
          <div className="filters">
            {TOPIC_FILTER[filter] && (
              <button className="chip chip-on" onClick={() => setFilter('All')}>{filter} ✕</button>
            )}
            {['All', ...(aiOn ? ['Decide', 'Routine', 'Noise'] : []), 'Leads', 'Showings', 'Question', 'Vendors', 'Scams'].map((f) => (
              <button key={f} className={'chip' + (filter === f ? ' chip-on' : '')} onClick={() => setFilter(f)}>
                {f}
              </button>
            ))}
          </div>
          {shown.length === 0 && <p className="muted">No emails here.</p>}
          {shown.map((m) => (
            <MailCard key={m.id} m={m} open={openId === m.id} onOpen={openMail} aiOn={aiOn} busy={aiBusy} onDraft={(id) => runAi('draft', id)} />
          ))}
        </section>
      )}

      {tab === 'analytics' && (
        <section>
          <h2>Email activity</h2>
          <p className="muted small">Last 7 days · orange is hot mail</p>
          <div className="card">
            <BarChart days={days} />
          </div>
          <div className="grid2">
            <div className="card metric"><b>{stats.total ? Math.round((stats.hot / stats.total) * 100) : 0}%</b><span>Hot lead share</span></div>
            <div className="card metric"><b>{stats.hotUnread}</b><span>Hot leads unread</span></div>
          </div>
        </section>
      )}

      {tab === 'alerts' && (
        <section>
          <h2>Alerts</h2>
          <div className="card">
            <Toggle label="Beep for every new email" on={settings.beepAll} onChange={(v) => updateSettings({ beepAll: v })} />
            <Toggle label="Keep beeping on urgent mail until I look" on={settings.repeatHot} onChange={(v) => updateSettings({ repeatHot: v })} />
            <Toggle
              label="Pop-up notifications"
              on={settings.popups}
              onChange={(v) => (v ? askPopups() : updateSettings({ popups: false }))}
            />
            <Toggle label="SMS alerts" soon />
            <Toggle label="Call alerts" soon />
          </div>
          <button
            className="btn btn-blue full"
            onClick={() => {
              setSoundOn(true);
              const saved = beepVol;
              if (beepVol <= 0) beepVol = 0.6; // the test always plays, even when the speaker is set to Off
              beep(4);
              playClip();
              beepVol = saved;
              setTimeout(() => {
                setSoundCheck(
                  'Sound check: speaker ' + (saved >= 0.6 ? 'Loud' : saved > 0 ? 'Low' : 'OFF (tap 🔇 at the top to turn it on)') +
                    ' · audio ' + (audioCtx ? audioCtx.state : 'not started') +
                    ' · tapped ' + (navigator.userActivation ? (navigator.userActivation.hasBeenActive ? 'yes' : 'no') : 'unknown') +
                    (window.self !== window.top ? ' · inside CashCow Mail' : ' · own page')
                );
              }, 400);
            }}
          >
            Send test alert
          </button>
          {soundCheck && <p className="muted small">{soundCheck}</p>}
          <p className="muted small">
            Hot means a score of 80 or more: deadlines, account notices, payment problems, or someone replying to you.
            Checks your inbox every minute while this page is open.
          </p>
          {data && data.mode === 'live' && (
            <button className="link small" onClick={logout}>Sign out</button>
          )}
          {data && data.customer ? (
            <>
              <CustomerBox customer={data.customer} onChanged={fetchMail} />
              <ProfessionPicker onSaved={() => fetchMail()} />
              <VendorManager onChanged={fetchMail} />
            </>
          ) : (
            <Plans />
          )}
        </section>
      )}

      {tab === 'tools' && !(data && data.customer) && (
        <section>
          <h2>More tools</h2>
          <AiAgent
            aiOn={aiOn}
            status={data && data.ai}
            busy={aiBusy}
            plan={todayPlan}
            items={items}
            run={runAi}
            showTopic={showTopic}
            openEmail={(id) => {
              setFilter('All');
              goInbox();
              setFromTool(true);
              setOpenId(id);
            }}
          />
          <div className="card">
            <b>Brevo CRM Sync</b>
            {data && data.brevo && data.brevo.on ? (
              <p className="small">
                On · <b className="green">{data.brevo.saved}</b> saved to Brevo since the last restart. Important senders
                (score 50+) are saved with a note every 5 minutes.
              </p>
            ) : (
              <p className="muted small">Off. Add BREVO_API_KEY on Render to turn it on.</p>
            )}
            {data && data.brevo && data.brevo.error && <p className="error small">Last Brevo error: {data.brevo.error}</p>}
          </div>
          <ToolsPanel onSignIn={() => setNeedLogin(true)} />
        </section>
      )}

      <nav className="bottomnav">
        {[
          ['radar', 'Radar', '◎'],
          ['inbox', 'Inbox', '✉'],
          ['analytics', 'Analytics', '▥'],
          ['alerts', 'Alerts', '🔔'],
          ...(data && data.customer ? [] : [['tools', 'Tools', '▦']]),
        ].map(([key, label, icon]) => (
          <button key={key} className={tab === key ? 'nav-on' : ''} onClick={() => (key === 'inbox' ? goInbox() : setTab(key))}>
            <span>{icon}</span>
            {label}
          </button>
        ))}
      </nav>
    </main>
  );
}

// The six AI tool buttons on the Tools page. Each one only reads and sorts; nothing is sent.
function AiAgent({ aiOn, status, busy, plan, items, run, showTopic, openEmail }) {
  const count = (topics) => items.filter((m) => m.ai && topics.includes(m.ai.topic)).length;
  const jobs = [
    {
      name: 'AI Project Coordinator',
      text: 'Today\'s to-do list from your mail, most urgent first.',
      button: busy === 'brief' ? 'Planning…' : 'Plan my day',
      onClick: () => run('brief'),
    },
    {
      name: 'AI Books & Invoices',
      text: 'Invoices, bills, receipts and payments. ' + count(['money']) + ' found.',
      button: 'Show',
      onClick: () => showTopic('Invoices & bills'),
      later: 'Full bookkeeping needs a books app.',
    },
    {
      name: 'AI Support & Onboarding',
      text: 'Customer problems and new clients. ' + count(['support', 'new_client']) + ' found.',
      button: 'Show',
      onClick: () => showTopic('Support & new clients'),
    },
    {
      name: 'AI Inbox Filter',
      text: 'Decision, routine or noise, with reply drafts.',
      button: busy === 'sort' ? 'Sorting…' : 'Sort my inbox',
      onClick: () => run('sort'),
    },
    {
      name: 'AI Focus Time',
      text: 'Meeting requests to accept or skip. ' + count(['meeting']) + ' found.',
      button: 'Show',
      onClick: () => showTopic('Meeting requests'),
      later: 'Blocking time needs a calendar.',
    },
    {
      name: 'AI Follow-ups',
      text: 'People waiting on you. ' + count(['follow_up']) + ' found.',
      button: 'Show',
      onClick: () => showTopic('Waiting on you'),
    },
  ];
  return (
    <div>
      <div className="card note small">
        {aiOn ? (
          <span>
            AI is on · <b className="green">{status.sorted}</b> emails sorted. Tap a tool to run it. Nothing is sent for you.
          </span>
        ) : (
          <span>AI is off. Add ANTHROPIC_API_KEY on Render to connect these tools.</span>
        )}
        {status && status.error && <p className="error small">Last AI error: {status.error}</p>}
      </div>
      <div className="grid2">
        {jobs.map((j) => (
          <button
            key={j.name}
            className="card tool"
            style={{ textAlign: 'left', color: 'inherit', opacity: aiOn ? 1 : 0.6 }}
            disabled={!aiOn || Boolean(busy)}
            onClick={j.onClick}
          >
            <b>{j.name}</b>
            <span className="muted small">{j.text}</span>
            {j.later && <span className="muted small">{j.later}</span>}
            <span className={aiOn ? 'tag tag-int' : 'badge-soon'}>{aiOn ? j.button : 'Off'}</span>
          </button>
        ))}
      </div>
      {plan && (
        <div className="card note small">
          <b>Today: {plan.headline}</b>
          {plan.todo.length > 0 && (
            <ol style={{ margin: '6px 0 0', paddingLeft: 18 }}>
              {plan.todo.map((t, i) => (
                <li key={i} style={{ marginBottom: 6 }}>
                  {t.id ? (
                    <button className="link small" style={{ textAlign: 'left' }} onClick={() => openEmail(t.id)}>
                      {t.task}
                    </button>
                  ) : (
                    t.task
                  )}
                  {t.why ? <span className="muted"> · {t.why}</span> : null}
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}

function Toggle({ label, on, onChange, soon }) {
  return (
    <div className="toggle-row">
      <span>{label}</span>
      {soon ? (
        <span className="badge-soon">Soon</span>
      ) : (
        <button className={'switch' + (on ? ' switch-on' : '')} onClick={() => onChange(!on)} aria-pressed={on}>
          <span />
        </button>
      )}
    </div>
  );
}
