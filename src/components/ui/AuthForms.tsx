'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { db } from '@/lib/supabase';
import { site } from '@/config/site';
import { Form } from './Form';
import { useBackendReady } from './Backend';
import { Icon, Skyline } from './art';

const origin = () => (typeof window === 'undefined' ? site.url : window.location.origin);
const check = <T extends { error: { message: string } | null }>(r: T) => { if (r.error) throw new Error(r.error.message); return r; };
const phoneField = { name: 'phone', label: 'Phone (international format, e.g. +919876543210)', type: 'tel' as const, required: true, minLength: 8, maxLength: 16 };

export function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  const ready = useBackendReady();
  return (
    <div className="wrap py-10 sm:py-14">
      <div className="glass mx-auto grid max-w-5xl overflow-hidden lg:grid-cols-2">
        <div className="relative hidden min-h-[36rem] lg:block">
          <Skyline city="dubai" className="absolute inset-0 h-full w-full" />
          <div className="absolute inset-0 bg-gradient-to-b from-ink/90 via-ink/30 to-ink/80" />
          <div className="relative p-10"><p className="eyebrow">{site.brand}</p><p className="mt-4 font-display text-4xl leading-tight">Your view of the skyline, and your records, in one place.</p>
            <ul className="mt-6 space-y-3 text-sm text-white/70">{['Tour reviewed properties in 3D', 'Keep documents private', 'Follow applications and enquiries'].map((t) => <li key={t} className="flex gap-3"><Icon name="shield" className="h-5 w-5 text-gold" />{t}</li>)}</ul></div>
        </div>
        <div className="min-w-0 p-6 sm:p-10">
          <h1 className="mb-6 text-4xl">{title}</h1>
          {!ready && <p className="mb-5 rounded-2xl border border-gold/35 bg-gold/10 p-4 text-sm leading-6">Accounts are not open yet. You can still explore the 3D cities and read how the platform works.</p>}
          {children}
        </div>
      </div>
    </div>
  );
}

function PhoneOtp({ role, name, onDone }: { role?: string; name?: boolean; onDone: () => void }) {
  const [phone, setPhone] = useState('');
  if (!phone) return (
    <Form submit="Send code" keep success="Code sent" fields={[...(name ? [{ name: 'full_name', label: 'Full name', required: true, maxLength: 120 }] : []), phoneField]}
      onSubmit={async (v) => {
        check(await db().auth.signInWithOtp({ phone: v.phone, options: { shouldCreateUser: Boolean(role), data: role ? { role, full_name: v.full_name } : undefined } }));
        setPhone(v.phone);
      }} />
  );
  return (
    <Form key="otp" submit="Verify code" keep fields={[{ name: 'token', label: `6-digit code sent to ${phone}`, required: true, minLength: 6, maxLength: 6 }]}
      onSubmit={async (v) => { check(await db().auth.verifyOtp({ phone, token: v.token, type: 'sms' })); onDone(); }} />
  );
}

function Tabs({ mode, set }: { mode: string; set: (m: string) => void }) {
  return <div className="mb-5 grid grid-cols-2 gap-1 rounded-full border border-white/10 bg-black/40 p-1">{['email', 'phone'].map((m) => <button key={m} type="button" aria-pressed={mode === m} className={`rounded-full py-2 text-sm transition ${mode === m ? 'bg-white text-black' : 'text-white/60 hover:text-white'}`} onClick={() => set(m)}>{m === 'email' ? 'Email' : 'Phone OTP'}</button>)}</div>;
}

export function Login() {
  const router = useRouter();
  const params = useSearchParams();
  const [mode, setMode] = useState('email');
  const next = params.get('next');
  const done = () => { router.push(next?.startsWith('/') && !next.startsWith('//') ? next : '/dashboard'); router.refresh(); };
  return (
    <Shell title="Sign in">
      {params.get('error') && <p className="mb-3 text-sm text-red-400">That link is invalid or expired. Request a new one.</p>}
      <Tabs mode={mode} set={setMode} />
      {mode === 'email' ? (
        <Form key="email" submit="Sign in" keep success="Signed in" fields={[{ name: 'email', label: 'Email', type: 'email', required: true }, { name: 'password', label: 'Password', type: 'password', required: true }]}
          onSubmit={async (v) => { check(await db().auth.signInWithPassword({ email: v.email, password: v.password })); done(); }} />
      ) : <PhoneOtp onDone={done} />}
      <div className="mt-4 flex justify-between text-sm text-white/60"><Link href="/forgot-password">Forgot password?</Link><Link href="/register">Create an account</Link></div>
    </Shell>
  );
}

const ROLES: [string, string][] = [['investor', 'Investor'], ['owner', 'Property Owner'], ['seller', 'Property Seller / Broker']];
export function Register() {
  const router = useRouter();
  const params = useSearchParams();
  const [mode, setMode] = useState('email');
  const [role, setRole] = useState(ROLES.some(([r]) => r === params.get('role')) ? params.get('role')! : 'investor');
  return (
    <Shell title="Create account">
      <fieldset className="mb-5"><legend className="mb-2 text-xs text-white/60">I am a</legend>
        <div className="grid gap-2 sm:grid-cols-3">{ROLES.map(([v, l]) => <label key={v} className={`cursor-pointer rounded-2xl border p-3 text-center text-xs leading-5 transition ${role === v ? 'border-gold bg-gold/10 text-white' : 'border-white/12 text-white/55 hover:border-white/30'}`}><input type="radio" name="role" value={v} checked={role === v} onChange={() => setRole(v)} className="sr-only" />{l}</label>)}</div>
      </fieldset>
      <Tabs mode={mode} set={setMode} />
      {mode === 'email' ? (
        <Form key="email" submit="Register" success="Check your email and open the verification link to activate your account."
          fields={[{ name: 'full_name', label: 'Full name', required: true, maxLength: 120 }, { name: 'email', label: 'Email', type: 'email', required: true },
            { name: 'password', label: 'Password (10+ characters)', type: 'password', required: true, minLength: 10 }]}
          onSubmit={async (v) => { check(await db().auth.signUp({ email: v.email, password: v.password, options: { data: { role, full_name: v.full_name }, emailRedirectTo: `${origin()}/auth/callback` } })); }} />
      ) : <PhoneOtp role={role} name onDone={() => { router.push('/dashboard'); router.refresh(); }} />}
      <p className="mt-4 text-sm text-white/60">By registering you accept the <Link className="underline" href="/terms">terms</Link> and <Link className="underline" href="/privacy">privacy policy</Link>.</p>
    </Shell>
  );
}

export function Forgot() {
  return (
    <Shell title="Reset password">
      <Form submit="Send reset link" success="If that address has an account, a reset link is on its way." fields={[{ name: 'email', label: 'Email', type: 'email', required: true }]}
        onSubmit={async (v) => { check(await db().auth.resetPasswordForEmail(v.email, { redirectTo: `${origin()}/auth/callback?next=/reset-password` })); }} />
    </Shell>
  );
}

export function Reset() {
  const router = useRouter();
  return (
    <Shell title="New password">
      <Form submit="Update password" success="Password updated" fields={[{ name: 'password', label: 'New password (10+ characters)', type: 'password', required: true, minLength: 10 }]}
        onSubmit={async (v) => { check(await db().auth.updateUser({ password: v.password })); router.push('/dashboard'); }} />
    </Shell>
  );
}
