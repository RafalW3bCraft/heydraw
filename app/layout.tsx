import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'DrawAI — Good things come around',
  description: 'Discover products, join a free draw, and see every winner.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
