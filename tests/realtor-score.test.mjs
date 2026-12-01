// The seven acceptance tests for realtor scoring. Fixtures only, no database.
// Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreEmail, DEFAULT_VENDOR_DOMAINS, groupVendorDomains } from '../lib/realtor-score.mjs';

const vendors = {
  ...DEFAULT_VENDOR_DOMAINS,
  title: ['lonestartitle.com'],
  lender: ['firstcitymortgage.com'],
};

test('1. look-alike "Zillow account suspended" phishing from support@ is a Threat, not a Vendor', () => {
  const r = scoreEmail({
    from: 'Zillow Premier Agent <support@zillow-agent-alerts.com>',
    subject: 'Your Zillow account has been suspended',
    body: 'We detected unusual activity. Verify your password within 24 hours to avoid losing your leads: http://185.22.14.9/login',
  }, vendors);
  assert.equal(r.category, 'threat');
  assert.ok(r.threat >= 80, 'threat ' + r.threat);
  assert.ok(r.intent <= 20, 'intent ' + r.intent);
});

test('2. closing documents from a title company are a Vendor', () => {
  const r = scoreEmail({
    from: 'Closing Team <closings@lonestartitle.com>',
    subject: 'Closing documents for 4410 Ridge Rd',
    body: 'Attached are the settlement statement and closing documents for your review before Friday.',
  }, vendors);
  assert.equal(r.category, 'vendor');
  assert.ok(r.intent <= 30, 'intent ' + r.intent);
  assert.ok(r.threat < 60, 'threat ' + r.threat);
});

test('3. pre-approved buyer asking to see a home Saturday is a Direct lead, intent 90+', () => {
  const r = scoreEmail({
    from: 'Maria Lopez <maria.lopez84@gmail.com>',
    subject: 'Showing request',
    body: "Hi! We're pre-approved for $450k. Can we see 123 Oak St this Saturday?",
  }, vendors);
  assert.equal(r.category, 'direct_lead');
  assert.ok(r.intent >= 90, 'intent ' + r.intent);
  assert.ok(r.threat < 60, 'threat ' + r.threat);
});

test('4. a Zillow lead notification is a Portal lead, intent 70+', () => {
  const r = scoreEmail({
    from: 'Zillow <leads@mail.zillow.com>',
    subject: 'New contact from Zillow',
    body: 'A buyer is interested in your listing and would like more information.',
  }, vendors);
  assert.equal(r.category, 'portal_lead');
  assert.ok(r.intent >= 70, 'intent ' + r.intent);
  assert.ok(r.threat < 60, 'threat ' + r.threat);
});

test('5. a marketing newsletter is Other, intent 10 or less', () => {
  const r = scoreEmail({
    from: 'Daily Deals <deals@shopmart-weekly.com>',
    subject: 'This week only: 30% off everything',
    body: 'Shop our biggest sale of the season. Free shipping on orders over $50.',
  }, vendors);
  assert.equal(r.category, 'other');
  assert.ok(r.intent <= 10, 'intent ' + r.intent);
});

test("6. seller asking what their home is worth and free tomorrow at 4 is a Direct lead, intent 90+", () => {
  const r = scoreEmail({
    from: 'Dan Whitaker <dwhitaker@outlook.com>',
    subject: 'Selling my house',
    body: "I'm thinking of selling my home on Elm. What's it worth? I'm free tomorrow at 4 if you can stop by.",
  }, vendors);
  assert.equal(r.category, 'direct_lead');
  assert.ok(r.intent >= 90, 'intent ' + r.intent);
});

test('7. guard: urgency words alone add no intent', () => {
  const r = scoreEmail({
    from: 'Promo <promo@getrich-now.biz>',
    subject: 'URGENT!!! ACT NOW',
    body: 'URGENT!!! This offer ends ASAP. ACT NOW before it is too late!!!',
  }, vendors);
  assert.ok(r.intent <= 20, 'intent ' + r.intent);
  assert.ok(!r.tags.includes('intent:scheduling'), 'urgency must not count as scheduling');
});

test('vendor domains from the database are grouped by kind', () => {
  const g = groupVendorDomains([
    { kind: 'portal', domain: 'zillow.com' },
    { kind: 'title', domain: 'lonestartitle.com' },
    { kind: 'bogus', domain: 'x.com' },
  ]);
  assert.deepEqual(g.portal, ['zillow.com']);
  assert.deepEqual(g.title, ['lonestartitle.com']);
  assert.deepEqual(g.lender, []);
});
