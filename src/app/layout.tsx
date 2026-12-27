import type { Metadata } from 'next';
import { Inter, Cormorant_Garamond } from 'next/font/google';
import './globals.css';
import { site } from '@/config/site';
import { Nav } from '@/components/ui/Nav';
import { Footer } from '@/components/ui/Footer';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
const display = Cormorant_Garamond({ subsets: ['latin'], weight: ['500', '600'], variable: '--font-display-face' });

export const metadata: Metadata = {
  title: { default: site.brand, template: `%s · ${site.brand}` },
  description: 'Explore verified properties in interactive 3D and manage sandbox investment records.',
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${display.variable}`}>
      <body className="font-sans antialiased">
        <Nav />
        <main>{children}</main>
        <Footer />
      </body>
    </html>
  );
}
