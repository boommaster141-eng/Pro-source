'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { db } from '@/lib/supabase';
import { isConfigured, site } from '@/config/site';
import { Form } from './Form';

const origin = () => (typeof window === 'undefined' ? site.url : window.location.origin);
const check = <T extends { error: { message: string } | null }>(r: T) => { if (r.error) throw new Error(r.error.message); return r; };
const phoneField = { name: 'phone', label: 'Phone (international format, e.g. +919876543210)', type: 'tel' as const, required: true, minLength: 8, maxLength: 16 };

export function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <div className="glass p-7">
        <h1 className="mb-5 text-4xl">{title}</h1>
        {!isConfigured && <p className="mb-4 rounded-xl border border-gold/40 bg-gold/10 p-3 text-sm">The backend is not connected yet. Add the Supabase values from <code>.env.example</code> and restart.</p>}
        <div className="[&_form]:grid-cols-1 [&_form>label]:col-span-full [&_form>div]:col-span-full">{children}</div>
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
  return <div className="mb-4 flex gap-2">{['email', 'phone'].map((m) => <button key={m} type="button" className={mode === m ? 'btn-gold' : 'btn-ghost'} onClick={() => set(m)}>{m === 'email' ? 'Email' : 'Phone OTP'}</button>)}</div>;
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
      <label className="mb-4 block text-xs text-white/60">I am a
        <select className="input mt-1" value={role} onChange={(e) => setRole(e.target.value)}>{ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      </label>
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
