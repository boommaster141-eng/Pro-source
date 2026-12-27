'use client';
import Link from 'next/link';
import { db } from '@/lib/supabase';
import { Form } from './Form';

/** Non-binding purchase offer on an available unit; requires an approved account (checked by the database). */
export function MakeOffer({ units, currency }: { units: { id: string; label: string }[]; currency: string }) {
  if (!units.length) return <p className="text-sm text-white/60">No units are available.</p>;
  return (
    <>
      <Form submit="Make offer" success="Offer sent. Follow it under Purchase offers in your dashboard."
        fields={[{ name: 'unit', label: 'Unit', type: 'select', required: true, options: units.map((u) => [u.id, u.label]) },
          { name: 'amount', label: `Amount (${currency})`, type: 'number', required: true, min: 1 }, { name: 'message', label: 'Message', type: 'textarea', maxLength: 1000 }]}
        onSubmit={async (v) => {
          if (!(await db().auth.getUser()).data.user) throw new Error('Sign in to make an offer.');
          const { error } = await db().rpc('make_sales_offer', { p_apartment: v.unit, p_amount: Number(v.amount), p_message: v.message });
          if (error) throw new Error(error.message);
        }} />
      <p className="mt-2 text-xs text-white/40">Non-binding; no money is collected. <Link className="underline" href="/login">Sign in</Link> first.</p>
    </>
  );
}
