// Scoring for professions other than realtor, and language detection.
// Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreEmail, DEFAULT_VENDOR_DOMAINS } from '../lib/realtor-score.mjs';
import { defaultDomainsFor, detectLanguage, cleanProfessions } from '../lib/professions.mjs';

const plumber = { ...DEFAULT_VENDOR_DOMAINS, ...defaultDomainsFor(['plumber']) };

test('a plumbing customer with a time and phone number is a direct lead', () => {
  const r = scoreEmail({ from: 'Maria Lopez <maria.lopez88@gmail.com>', subject: 'Water heater leaking',
    body: 'Hi, I need someone to look at my water heater, it is leaking. Can you come tomorrow morning? 214-555-0199' }, plumber, ['plumber']);
  assert.equal(r.category, 'direct_lead');
  assert.ok(r.intent >= 70, 'intent ' + r.intent);
  assert.equal(r.language, 'en');
});

test('a Spanish cleaning request is a direct lead and detected as Spanish', () => {
  const r = scoreEmail({ from: 'Rosa <rosa.g@yahoo.com>', subject: 'Cotización',
    body: 'Hola, necesito una cotización para limpieza de mi casa el sábado. Gracias.' }, DEFAULT_VENDOR_DOMAINS, ['cleaning']);
  assert.equal(r.category, 'direct_lead');
  assert.equal(r.language, 'es');
});

test('a law-office lead from Avvo is a portal lead', () => {
  const law = { ...DEFAULT_VENDOR_DOMAINS, ...defaultDomainsFor(['lawyer']) };
  const r = scoreEmail({ from: 'Avvo <leads@avvo.com>', subject: 'New client message', body: 'A potential client sent you a message about a car accident.' }, law, ['lawyer']);
  assert.equal(r.category, 'portal_lead');
});

test('a shop newsletter is not a lead for a salon', () => {
  const r = scoreEmail({ from: 'Beauty Supply <news@beautysupplyco.com>', subject: 'Holiday sale',
    body: 'Save 20% on hair color this weekend only. Shop now.' }, DEFAULT_VENDOR_DOMAINS, ['salon']);
  assert.notEqual(r.category, 'direct_lead');
});

test('a scam still beats a lead for any profession', () => {
  const r = scoreEmail({ from: 'PayPal <service@paypa1-secure.com>', subject: 'Your account is locked',
    body: 'Verify your account within 24 hours: http://185.22.14.9/login. Need a quote?' }, plumber, ['plumber']);
  assert.equal(r.category, 'threat');
});

test('language detection and profession cleanup', () => {
  assert.equal(detectLanguage('Bonjour, j\'ai besoin d\'un devis pour mon toit, merci'), 'fr');
  assert.equal(detectLanguage('您好，我需要报价'), 'zh');
  assert.equal(detectLanguage('안녕하세요 견적 부탁드립니다'), 'ko');
  assert.deepEqual(cleanProfessions(['bogus']), ['realtor']);
});
