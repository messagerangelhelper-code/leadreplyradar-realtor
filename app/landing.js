'use client';

// The first screen a new visitor sees: what the app does, the plans, and
// three ways in (start a free trial, see the sample inbox, or sign in).

const FEATURES = [
  {
    icon: '🔥',
    title: 'Hot leads go to the top',
    text: 'Customers who are ready to buy or book land in "Leads to answer first", and your bell rings so you reply before a competitor does.',
  },
  {
    icon: '🛡️',
    title: 'Scam warnings',
    text: 'Fake emails that pretend to be your bank, PayPal, Zillow or DocuSign get a Scam label. A scam never rings your bell.',
  },
  {
    icon: '🏷️',
    title: 'Made for your trade',
    text: 'Tick your profession: plumber, salon, law office, dentist, realtor and 25+ more. It knows the lead sites and words your customers use.',
  },
  {
    icon: '🌎',
    title: 'Every language your customers speak',
    text: 'Spots leads written in English, Spanish, French, Portuguese, Chinese and Korean, and labels each one so you know who to answer first.',
  },
  {
    icon: '📊',
    title: 'Your day at a glance',
    text: 'New leads, appointments asked for and scam warnings, counted at the top of your screen.',
  },
];

const STEPS = [
  ['Create your account', 'Just an email and a password.'],
  ['Pick a plan', 'Add a card at checkout. Your first 14 days are free.'],
  ['Connect your inbox', 'Gmail, Outlook, Yahoo, iCloud, AOL or Zoho, with an app password.'],
];

const PLANS = [
  { name: 'Starter', price: 19, for: 'One inbox, for solo owners' },
  { name: 'Pro', price: 29, for: 'Busy businesses juggling many customers', best: true },
  { name: 'Business', price: 49, for: 'Teams, offices and brokerages' },
];

const FAQ = [
  ['Will I be charged during the trial?', 'No. Checkout asks for a card, but nothing is charged for 14 days. Cancel before then and you pay nothing.'],
  ['Is my email password safe?', 'You connect with an app password, never your main password, and it is stored encrypted. You can remove it at any time.'],
  ['Which leads does it catch?', 'Customers who email you directly, plus the lead sites for your trade: Zillow and Realtor.com for agents, Angi and Thumbtack for home services, Avvo for lawyers, Zocdoc for health offices, Booksy and Vagaro for salons, and more.'],
  ['Does it work in Spanish?', 'Yes. Tick the languages your customers use. It catches leads in English, Spanish, French, Portuguese, Chinese and Korean.'],
];

export default function Landing({ onTrial, onSignIn, onSample }) {
  return (
    <main className="wrap lp">
      <header className="topbar">
        <h1>LeadReplyRadar</h1>
        <button className="link" onClick={onSignIn}>Sign in</button>
      </header>

      <section className="lp-hero">
        <p className="lp-kicker">For realtors, home services, law offices, salons, clinics and more</p>
        <h2 className="lp-title">Stop losing leads in a crowded inbox.</h2>
        <p className="lp-sub">
          LeadReplyRadar reads your email and puts real customers at the top, in any language, so you answer the right people first and win more business.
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
