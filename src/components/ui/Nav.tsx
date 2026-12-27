'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { site, isConfigured } from '@/config/site';
import { db } from '@/lib/supabase';
import { Logo } from './art';

const links = [['/explore', 'Explore'], ['/city', '3D City'], ['/international', 'International'], ['/how-it-works', 'How It Works'], ['/investment', 'Investment'], ['/property-owners', 'Owners'], ['/sellers', 'Sellers'], ['/contact', 'Contact']];

export function Nav() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    if (!isConfigured) return;
    db().auth.getSession().then(({ data }) => setSignedIn(Boolean(data.session)));
    const { data } = db().auth.onAuthStateChange((_e, s) => setSignedIn(Boolean(s)));
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24);
    on(); window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  const auth = signedIn
    ? <><Link className="btn-primary" href="/dashboard">Dashboard</Link><form action="/auth/signout" method="post"><button className="btn-ghost">Sign out</button></form></>
    : <><Link className="btn-ghost" href="/login">Login</Link><Link className="btn-gold" href="/register">Register</Link></>;
  const clear = path === '/' && !scrolled && !open;
  return (
    <header className={`sticky top-0 z-40 border-b transition-colors duration-300 ${clear ? 'border-transparent bg-gradient-to-b from-black/60 to-transparent' : 'border-white/10 bg-ink/85 backdrop-blur-xl'}`}>
      <div className="mx-auto flex h-[4.5rem] max-w-7xl items-center justify-between gap-3 px-5 sm:px-8">
        <Link href="/" className="flex min-w-0 items-center gap-2.5 font-display text-2xl whitespace-nowrap"><Logo />{site.brand}</Link>
        <nav aria-label="Main" className="hidden items-center gap-5 text-[13px] text-white/70 xl:flex">
          {links.map(([h, l]) => <Link key={h} href={h} aria-current={path === h ? 'page' : undefined} className={`whitespace-nowrap transition ${path === h || path.startsWith(h + '/') ? 'text-gold' : 'hover:text-white'}`}>{l}</Link>)}
        </nav>
        <div className="hidden items-center gap-2 sm:flex">{auth}</div>
        <button className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-white/20 xl:hidden" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)}>
          <svg viewBox="0 0 24 24" className="h-5 w-5" stroke="currentColor" strokeWidth="1.5" aria-hidden><path d={open ? 'M6 6l12 12M18 6 6 18' : 'M4 8h16M4 16h16'} /></svg>
        </button>
      </div>
      {open && (
        <div className="enter max-h-[calc(100svh-4.5rem)] overflow-y-auto border-t border-white/10 bg-ink px-5 pb-8 pt-3 xl:hidden">
          {links.map(([h, l]) => <Link key={h} href={h} className={`block border-b border-white/10 py-3 font-display text-2xl ${path === h ? 'text-gold' : ''}`}>{l}</Link>)}
          <div className="mt-6 flex flex-wrap gap-2 sm:hidden">{auth}</div>
        </div>
      )}
    </header>
  );
}
