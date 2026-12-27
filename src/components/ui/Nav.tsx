'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { site, isConfigured } from '@/config/site';
import { db } from '@/lib/supabase';

const links = [['/explore', 'Explore'], ['/city', '3D City'], ['/international', 'International'], ['/how-it-works', 'How It Works'], ['/investment', 'Investment'], ['/property-owners', 'Owners'], ['/sellers', 'Sellers'], ['/contact', 'Contact']];

export function Nav() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    if (!isConfigured) return;
    db().auth.getSession().then(({ data }) => setSignedIn(Boolean(data.session)));
    const { data } = db().auth.onAuthStateChange((_e, s) => setSignedIn(Boolean(s)));
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => setOpen(false), [path]);
  const auth = signedIn
    ? <><Link className="btn-primary" href="/dashboard">Dashboard</Link><form action="/auth/signout" method="post"><button className="btn-ghost">Sign out</button></form></>
    : <><Link className="btn-ghost" href="/login">Login</Link><Link className="btn-gold" href="/register">Register</Link></>;
  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-ink/75 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4">
        <Link href="/" className="font-display text-2xl whitespace-nowrap">{site.brand}</Link>
        <nav className="hidden gap-5 text-sm text-white/70 xl:flex">
          {links.map(([h, l]) => <Link key={h} href={h} className={path === h ? 'text-gold' : 'hover:text-white'}>{l}</Link>)}
        </nav>
        <div className="hidden items-center gap-2 sm:flex">{auth}</div>
        <button className="btn-ghost xl:hidden" aria-expanded={open} onClick={() => setOpen(!open)}>Menu</button>
      </div>
      {open && (
        <div className="grid gap-3 border-t border-white/10 px-4 py-4 text-sm xl:hidden">
          {links.map(([h, l]) => <Link key={h} href={h}>{l}</Link>)}
          <div className="flex gap-2 sm:hidden">{auth}</div>
        </div>
      )}
    </header>
  );
}
