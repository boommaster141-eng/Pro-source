'use client';
import { db } from '@/lib/supabase';
import { Form } from './Form';

export function ContactForm({ propertyId }: { propertyId?: string }) {
  return (
    <Form submit="Send enquiry" success="Sent. Your message has been recorded."
      fields={[{ name: 'name', label: 'Name', required: true, minLength: 2, maxLength: 120 }, { name: 'email', label: 'Email', type: 'email', required: true },
        { name: 'message', label: 'Message', type: 'textarea', required: true, minLength: 5, maxLength: 2000 }]}
      onSubmit={async (v) => {
        const { error } = await db().rpc('submit_enquiry', { p_property: propertyId ?? null, p_name: v.name, p_email: v.email, p_message: v.message });
        if (error) throw new Error(error.message);
      }} />
  );
}
