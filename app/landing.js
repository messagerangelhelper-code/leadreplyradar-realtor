'use client';

// The first screen a new visitor sees: what the app does, the plans, and
// three ways in (start a free trial, see the sample inbox, or sign in).

const FEATURES = [
  {
    icon: '🔥',
    title: 'Hot leads go to the top',
    text: 'Buyers and sellers who are ready to move land in "Leads to answer first", and your bell rings so you reply before another agent does.',
  },
  {
    icon: '🛡️',
    title: 'Scam warnings',
    text: 'Fake emails that pretend to be Zillow, DocuSign or your bank get a Scam label. A scam never rings your bell.',
  },
  {
    icon: '🏷️',
    title: 'Vendors sorted out',
    text: 'Add your title company and lender once. Their emails get a Vendor label so they never crowd out a new client.',
  },
  {
    icon: '📊',
    title: 'Your day at a glance',
    text: 'New leads, showings asked for and scam warnings, counted at the top of your screen.',
  },
];

const STEPS = [
  ['Create your account', 'Just an email and a password.'],
  ['Pick a plan', 'Add a card at checkout. Your first 14 days are free.'],
  ['Connect your inbox', 'Gmail, Outlook, Yahoo, iCloud, AOL or Zoho, with an app password.'],
];

const PLANS = [
  { name: 'Starter', price: 19, for: 'One inbox, for solo agents' },
  { name: 'Pro', price: 29, for: 'Busy agents juggling many buyers and sellers', best: true },
  { name: 'Business', price: 49, for: 'Teams and brokerages' },
];

const FAQ = [
  ['Will I be charged during the trial?', 'No. Checkout asks for a card, but nothing is charged for 14 days. Cancel before then and you pay nothing.'],
  ['Is my email password safe?', 'You connect with an app password, never your main password, and it is stored encrypted. You can remove it at any time.'],
  ['Which leads does it catch?', 'Zillow, Realtor.com, Redfin, Homes.com and Trulia leads, plus buyers and sellers who email you directly.'],
];

export default function Landing({ onTrial, onSignIn, onSample }) {
  return (
    <main className="wrap lp">
      <header className="topbar">
        <h1>LeadReplyRadar <span className="muted small">for Realtors</span></h1>
        <button className="link" onClick={onSignIn}>Sign in</button>
      </header>

      <section className="lp-hero">
        <p className="lp-kicker">For real estate agents</p>
        <h2 className="lp-title">Stop losing leads in a crowded inbox.</h2>
        <p className="lp-sub">
          LeadReplyRadar reads your email and puts buyers and sellers at the top, so you answer the right people first and close more deals.
        </p>
        <button className="btn btn-orange full" onClick={onTrial}>Start my 14-day free trial</button>
        <button className="btn lp-ghost full" onClick={onSample}>See a sample inbox</button>
        <p className="muted small lp-center">Card needed at checkout. No charge for 14 days. Cancel any time.</p>
      </section>

      <section>
        <h2>What it does</h2>
        {FEATURES.map((f) => (
          <div key={f.title} className="card lp-feature">
            <span className="lp-icon" aria-hidden="true">{f.icon}</span>
            <div>
              <strong>{f.title}</strong>
              <p className="muted small">{f.text}</p>
            </div>
          </div>
        ))}
      </section>

      <section>
        <h2>How to start</h2>
        <div className="card">
          {STEPS.map(([t, d], i) => (
            <div key={t} className="lp-step">
              <span className="lp-num">{i + 1}</span>
              <div>
                <strong>{t}</strong>
                <p className="muted small">{d}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section id="pricing">
        <h2>Plans</h2>
        {PLANS.map((p) => (
          <div key={p.name} className={'card' + (p.best ? ' lp-best' : '')}>
            {p.best && <span className="lp-badge">Most popular</span>}
            <div className="lp-plan">
              <strong>{p.name}</strong>
              <span><strong className="lp-price">${p.price}</strong><span className="muted small"> / month</span></span>
            </div>
            <p className="muted small">{p.for}</p>
            <button className={'btn full ' + (p.best ? 'btn-orange' : 'btn-blue')} onClick={onTrial}>Start free trial</button>
          </div>
        ))}
      </section>

      <section>
        <h2>Questions</h2>
        {FAQ.map(([q, a]) => (
          <div key={q} className="card">
            <strong>{q}</strong>
            <p className="muted small">{a}</p>
          </div>
        ))}
      </section>

      <button className="btn btn-orange full" onClick={onTrial}>Start my 14-day free trial</button>
      <p className="muted small lp-center">
        Already have an account? <button className="link small" onClick={onSignIn}>Sign in</button>
      </p>
      <p className="muted small lp-center">
        A <a className="link" href="https://cashcowai.online" target="_blank" rel="noopener noreferrer">CashCow</a> app
      </p>
    </main>
  );
}
