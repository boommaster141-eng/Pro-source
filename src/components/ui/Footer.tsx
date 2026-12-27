import Link from 'next/link';
import { site } from '@/config/site';

const links = [['/about', 'About Us'], ['/faqs', 'FAQs'], ['/contact', 'Contact'], ['/privacy', 'Privacy Policy'], ['/terms', 'Terms and Conditions'], ['/risk', 'Risk Disclosure']];
export function Footer() {
  return (
    <footer className="mt-20 border-t border-white/10 px-4 py-10 text-sm text-white/50">
      <div className="mx-auto max-w-7xl space-y-3">
        <div className="flex flex-wrap gap-4">{links.map(([h, l]) => <Link key={h} href={h} className="hover:text-white">{l}</Link>)}</div>
        <p>Sandbox mode: no real money is accepted. Units or tokens recorded here are not legal title to any property, and no return is guaranteed.</p>
        <p>© {site.brand}</p>
      </div>
    </footer>
  );
}
