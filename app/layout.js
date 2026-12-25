import './globals.css';

export const metadata = {
  title: 'LeadReplyRadar: answer real customers first',
  description: 'Answer real customers first, in any language, and spot scam emails before you click.',
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0B1220',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
