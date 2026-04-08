import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Aggregator Developer Portal',
  description: 'Build on the Aggregator platform',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
