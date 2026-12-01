import './globals.css';

export const metadata = {
  title: 'LeadReplyRadar for Realtors',
  description: 'Answer buyer and seller leads first, and spot scam emails before you click.',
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
