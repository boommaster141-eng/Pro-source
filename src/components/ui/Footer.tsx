import Link from 'next/link';
import { site } from '@/config/site';
import { DESTINATIONS } from '@/config/destinations';
import { Logo } from './art';

const columns: [string, [string, string][]][] = [
  ['Discover', [['/explore', 'Properties'], ['/city', '3D City'], ['/how-it-works', 'How It Works'], ['/investment', 'Investment Information']]],
  ['Destinations', DESTINATIONS.map((d) => [`/international/${d.slug}`, d.name])],
  ['Company', [['/about', 'About Us'], ['/property-owners', 'Property Owners'], ['/sellers', 'Sellers'], ['/contact', 'Contact'], ['/faqs', 'FAQs']]],
  ['Legal', [['/privacy', 'Privacy Policy'], ['/terms', 'Terms and Conditions'], ['/risk', 'Risk Disclosure'], ['/credits', 'Image credits']]],
];
export function Footer() {
  return (
    <footer className="mt-24 border-t border-white/10 bg-black/40 text-sm text-white/55">
      <div className="wrap grid grid-cols-2 gap-10 py-14 lg:grid-cols-[1.6fr_repeat(4,1fr)]">
        <div className="col-span-2 lg:col-span-1"><p className="flex items-center gap-2.5 font-display text-2xl text-white"><Logo />{site.brand}</p><p className="mt-4 max-w-xs leading-6">Reviewed property, explored in three dimensions.</p></div>
        {columns.map(([h, items]) => <div key={h}><p className="eyebrow mb-4">{h}</p><ul className="space-y-2.5">{items.map(([href, l]) => <li key={href}><Link href={href} className="hover:text-white">{l}</Link></li>)}</ul></div>)}
      </div>
      <div className="border-t border-white/10"><div className="wrap flex flex-wrap justify-between gap-3 py-6 text-xs text-white/40"><p className="max-w-3xl">Sandbox mode: no real money is accepted. Units or tokens recorded here are not legal title to any property, and no return is guaranteed.</p><p>© {site.brand}</p></div></div>
    </footer>
  );
}
