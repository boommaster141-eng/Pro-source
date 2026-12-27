'use client';
import { useEffect } from 'react';
import { db } from '@/lib/supabase';
import { date, money } from '@/lib/format';
import { Form } from '@/components/ui/Form';
import { Act, Badge, Card, Loaded, Table, must, openPrivate, rpc, uid, upload, useLoad, type Row } from './kit';

export function Profile() {
  const q = useLoad(async () => {
    const id = await uid();
    return { id, p: await must(db().from('profiles').select('*').eq('user_id', id).single()) as Row, u: await must(db().from('users').select('*').eq('id', id).single()) as Row };
  });
  return (
    <Loaded q={q}>{({ id, p, u }) => (
      <>
        <Card title="Account"><p className="text-sm text-white/70">{u.email || u.phone} · {u.role_key.replace('_', ' ')} · <Badge v={u.status} /></p>{u.status_reason && <p className="text-sm text-gold">{u.status_reason}</p>}</Card>
        <Card title="Profile">
          <Form keep submit="Save profile" fields={[
            { name: 'full_name', label: 'Full name', required: true, maxLength: 120, defaultValue: p.full_name },
            { name: 'contact_phone', label: 'Contact phone', type: 'tel', maxLength: 30, defaultValue: p.contact_phone },
            { name: 'country', label: 'Country', maxLength: 80, defaultValue: p.country },
            { name: 'company_name', label: 'Company', maxLength: 160, defaultValue: p.company_name },
            { name: 'bio', label: 'About', type: 'textarea', maxLength: 1000, defaultValue: p.bio }]}
            onSubmit={async (v) => { await must(db().from('profiles').update({ full_name: v.full_name, contact_phone: v.contact_phone, country: v.country, company_name: v.company_name, bio: v.bio }).eq('user_id', id)); }} />
        </Card>
      </>
    )}</Loaded>
  );
}

export function Kyc() {
  const q = useLoad(async () => must(db().from('kyc_records').select('*').eq('user_id', await uid()).order('created_at', { ascending: false })));
  return (
    <>
      <Card title="Submit identity document">
        <Form submit="Submit for review" success="Submitted for review." fields={[
          { name: 'legal_name', label: 'Legal name', required: true, minLength: 2, maxLength: 160 },
          { name: 'document_type', label: 'Document type', type: 'select', required: true, options: [['passport', 'Passport'], ['national_id', 'National ID'], ['driving_licence', 'Driving licence'], ['company_registration', 'Company registration']] },
          { name: 'file', label: 'PDF, JPEG or PNG (max 10 MB)', type: 'file', accept: '.pdf,.jpg,.jpeg,.png', required: true }]}
          onSubmit={async (v) => {
            const path = await upload('kyc-documents', await uid(), v.files!.file);
            await rpc('submit_kyc', { p_legal_name: v.legal_name, p_document_type: v.document_type, p_document_path: path });
            await q.reload();
          }} />
      </Card>
      <Card title="Submissions"><Loaded q={q}>{(rows) => <Table rows={rows as Row[]} cols={[
        ['Submitted', (r) => date(r.created_at)], ['Name', (r) => r.legal_name], ['Status', (r) => <Badge v={r.status} />], ['Note', (r) => r.review_note ?? '—'],
        ['Document', (r) => <Act label="View" run={() => openPrivate('kyc-documents', r.document_path)} />]]} />}</Loaded></Card>
    </>
  );
}

export function Notifications() {
  const q = useLoad(async () => must(db().from('notifications').select('*').order('created_at', { ascending: false }).limit(100)));
  useEffect(() => {
    const channel = db().channel('notifications').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, () => q.reload()).subscribe();
    return () => { db().removeChannel(channel); };
  }, [q.reload]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Card action={<button className="btn-ghost !py-1 text-xs" onClick={() => q.reload()}>Refresh</button>}>
      <Loaded q={q}>{(rows) => <Table empty="No notifications." rows={rows as Row[]} cols={[
        ['When', (r) => date(r.created_at)], ['Title', (r) => <span className={r.read_at ? 'text-white/50' : 'font-semibold'}>{r.title}</span>], ['Detail', (r) => r.body],
        ['', (r) => r.read_at ? 'Read' : <Act label="Mark read" done={q.reload} run={() => must(db().from('notifications').update({ read_at: new Date().toISOString() }).eq('id', r.id))} />]]} />}</Loaded>
    </Card>
  );
}

export function Support({ staff = false }: { staff?: boolean }) {
  const q = useLoad(async () => {
    let query = db().from('support_tickets').select('*,support_messages(*)').order('created_at', { ascending: false });
    if (!staff) query = query.eq('user_id', await uid());
    return must(query);
  }, [staff]);
  return (
    <>
      {!staff && <Card title="Open a ticket"><Form submit="Create ticket" success="Ticket created." fields={[
        { name: 'subject', label: 'Subject', required: true, minLength: 3, maxLength: 160 }, { name: 'body', label: 'Describe the problem', type: 'textarea', required: true, minLength: 5, maxLength: 3000 }]}
        onSubmit={async (v) => { await must(db().from('support_tickets').insert({ subject: v.subject, body: v.body })); await q.reload(); }} /></Card>}
      <Loaded q={q}>{(rows) => (rows as Row[]).length === 0 ? <Card><p className="text-sm text-white/50">No tickets.</p></Card> : <>{(rows as Row[]).map((t) => (
        <Card key={t.id} title={t.subject} action={<Badge v={t.status} />}>
          <p className="text-sm text-white/70">{t.body}</p>
          {[...t.support_messages].sort((a: Row, b: Row) => a.created_at.localeCompare(b.created_at)).map((m: Row) => <p key={m.id} className="mt-2 border-l-2 border-royal pl-3 text-sm"><span className="text-white/40">{m.author_id === t.user_id ? 'Requester' : 'Support'}:</span> {m.body}</p>)}
          <div className="mt-3"><Form inline submit="Reply" fields={[{ name: 'body', label: 'Reply', required: true, maxLength: 3000 }]}
            onSubmit={async (v) => { await must(db().from('support_messages').insert({ ticket_id: t.id, body: v.body })); await q.reload(); }} /></div>
          {staff && <div className="mt-2 flex gap-2">{['in_progress', 'resolved', 'closed'].filter((s) => s !== t.status).map((s) => <Act key={s} label={`Mark ${s.replace('_', ' ')}`} done={q.reload} run={() => rpc('set_ticket_status', { p_id: t.id, p_status: s })} />)}</div>}
        </Card>))}</>}</Loaded>
    </>
  );
}

/** Negotiations seen by the buyer (`buyer`) or by the lister of the property. */
export function SalesOffers({ as, acceptedOnly = false }: { as: 'buyer' | 'lister'; acceptedOnly?: boolean }) {
  const q = useLoad(async () => {
    const me = await uid();
    const rows = await must(db().from('sales_offers').select('*,apartments(unit_number),properties(title,currency,owner_id)').order('updated_at', { ascending: false })) as Row[];
    return rows.filter((r) => (as === 'buyer' ? r.buyer_id === me : r.properties?.owner_id === me) && (!acceptedOnly || r.status === 'accepted'));
  }, [as, acceptedOnly]);
  const respond = (id: string, p_action: string, p_amount?: number) => rpc('respond_sales_offer', { p_id: id, p_action, p_amount: p_amount ?? null });
  return (
    <Card><Loaded q={q}>{(rows) => <Table empty={acceptedOnly ? 'No completed negotiations yet.' : 'No offers yet.'} rows={rows} cols={[
      ['Property', (r) => `${r.properties?.title ?? '—'} · ${r.apartments?.unit_number ?? ''}`], ['Offer', (r) => money(r.amount, r.properties?.currency)],
      ['Counter', (r) => money(r.counter_amount, r.properties?.currency)], ['Status', (r) => <Badge v={r.status} />], ['Message', (r) => r.message || '—'],
      ['', (r) => !['open', 'countered'].includes(r.status) ? null : as === 'lister' ? (
        <span className="flex gap-1">{r.status === 'open' && <Act label="Accept" done={q.reload} confirm="Accept and reserve this unit?" run={() => respond(r.id, 'accept')} />}
          <Act label="Counter" ask="Counter amount" done={q.reload} run={(v) => respond(r.id, 'counter', Number(v))} /><Act label="Reject" done={q.reload} run={() => respond(r.id, 'reject')} /></span>
      ) : (
        <span className="flex gap-1">{r.status === 'countered' && <Act label="Accept counter" done={q.reload} run={() => respond(r.id, 'accept_counter')} />}<Act label="Withdraw" done={q.reload} run={() => respond(r.id, 'withdraw')} /></span>
      )]]} />}</Loaded></Card>
  );
}

export function Leads({ staff = false }: { staff?: boolean }) {
  const q = useLoad(async () => {
    const me = await uid();
    const rows = await must(db().from('enquiries').select('*,properties(title,owner_id)').order('created_at', { ascending: false })) as Row[];
    return staff ? rows : rows.filter((r) => r.properties?.owner_id === me);
  }, [staff]);
  const update = (id: string, patch: Row) => must(db().from('enquiries').update(patch).eq('id', id));
  return (
    <Card><Loaded q={q}>{(rows) => <Table empty="No enquiries yet." rows={rows} cols={[
      ['Received', (r) => date(r.created_at)], ['From', (r) => <>{r.name}<br /><a className="text-gold" href={`mailto:${r.email}`}>{r.email}</a></>], ['Property', (r) => r.properties?.title ?? 'Contact form'], ['Message', (r) => r.message],
      ['Lead stage', (r) => <select className="input !w-auto" aria-label="Lead stage" value={r.status} onChange={async (e) => { await update(r.id, { status: e.target.value }); q.reload(); }}>{['new', 'contacted', 'qualified', 'won', 'lost'].map((s) => <option key={s}>{s}</option>)}</select>],
      ['Notes', (r) => <><span className="block text-white/60">{r.notes}</span><Act label="Edit note" ask="Lead note" done={q.reload} run={(v) => update(r.id, { notes: v })} /></>]]} />}</Loaded></Card>
  );
}
