import { scoreEmail } from './score';

// Sample realtor emails, shown until a mailbox is connected.
const now = Date.now();
const h = (n) => new Date(now - n * 3600 * 1000).toISOString();

const raw = [
  { id: 'd1', fromName: 'Maria Lopez', fromAddress: 'maria.lopez84@gmail.com', subject: 'Showing request for 123 Oak St', text: "Hi! We're pre-approved for $450k. Can we see 123 Oak St this Saturday? Morning works best for us.", date: h(1), unread: true },
  { id: 'd2', fromName: 'Zillow', fromAddress: 'leads@mail.zillow.com', subject: 'New contact: buyer interested in 88 Willow Ln', text: 'A buyer is interested in your listing at 88 Willow Ln and would like more information. Reply soon to connect.', date: h(2), unread: true },
  { id: 'd3', fromName: 'Dan Whitaker', fromAddress: 'dwhitaker@outlook.com', subject: 'Selling my house', text: "I'm thinking of selling my home on Elm. What's it worth? I'm free tomorrow at 4 if you can stop by.", date: h(4), unread: true },
  { id: 'd4', fromName: 'Closing Team', company: 'Lone Star Title', fromAddress: 'closings@lonestartitle.com', subject: 'Closing documents for 4410 Ridge Rd', text: 'Attached are the settlement statement and closing documents for your review before Friday.', date: h(6), unread: false },
  { id: 'd5', fromName: 'Realtor.com', fromAddress: 'leads@realtor.com', subject: 'New lead: seller in 75119', text: 'A homeowner in 75119 requested a home value estimate and wants to talk to a local agent.', date: h(9), unread: true },
  { id: 'd6', fromName: 'DocuSign', fromAddress: 'dse@docusign.net', subject: 'Please sign: Purchase agreement, 123 Oak St', text: 'Your document is ready for signature.', date: h(20), unread: false },
  { id: 'd7', fromName: 'Zillow Premier Agent', fromAddress: 'support@zillow-agent-alerts.com', subject: 'Your Zillow account has been suspended', text: 'We detected unusual activity. Verify your password within 24 hours to avoid losing your leads.', date: h(30), unread: false },
  { id: 'd8', fromName: 'First City Mortgage', fromAddress: 'loans@firstcitymortgage.com', subject: 'Pre-approval letter for the Lopez file', text: 'The updated pre-approval letter is attached for your buyers.', date: h(40), unread: false },
  { id: 'd9', fromName: 'Home Decor Weekly', fromAddress: 'deals@homedecor-weekly.com', subject: 'This week only: 30% off', text: 'Shop our biggest sale of the season. Free shipping on orders over $50. Unsubscribe below.', date: h(60), unread: false },
];

// The sample title company and lender, as if the realtor had added them.
export const DEMO_VENDOR_DOMAINS = {
  portal: ['zillow.com', 'realtor.com', 'redfin.com', 'homes.com', 'trulia.com', 'opcity.com', 'homelight.com'],
  transaction: ['docusign.net', 'docusign.com', 'dotloop.com', 'skyslope.com', 'authentisign.com'],
  title: ['lonestartitle.com'],
  lender: ['firstcitymortgage.com'],
};

export function demoEmails() {
  return raw.map((m) => ({
    ...m,
    account: 'demo',
    preview: m.text.slice(0, 160),
    body: m.text,
    link: null,
    ...scoreEmail(m),
  }));
}
