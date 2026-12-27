-- Helpers, triggers and state-transition RPCs. All SECURITY DEFINER functions pin search_path.

create function my_status() returns account_status language sql stable security definer set search_path=public,pg_temp
as $$ select status from users where id = auth.uid() $$;

create function my_role() returns text language sql stable security definer set search_path=public,pg_temp
as $$ select role_key from users where id = auth.uid() $$;

create function has_permission(p text) returns boolean language sql stable security definer set search_path=public,pg_temp
as $$
  select exists (select 1 from users u where u.id = auth.uid() and u.status = 'approved' and (
    u.role_key = 'super_admin' or (u.role_key = 'admin_staff' and exists (
      select 1 from staff_permissions s where s.user_id = u.id and s.permission = p))))
$$;

create function owns_property(pid uuid) returns boolean language sql stable security definer set search_path=public,pg_temp
as $$ select exists (select 1 from properties where id = pid and owner_id = auth.uid()) $$;

-- Owner may edit content only while draft/rejected and while the account is approved.
create function can_edit_property(pid uuid) returns boolean language sql stable security definer set search_path=public,pg_temp
as $$ select has_permission('properties.review') or exists (
  select 1 from properties p join users u on u.id = p.owner_id
  where p.id = pid and p.owner_id = auth.uid() and p.status in ('draft','rejected') and u.status = 'approved') $$;

create function can_view_property(pid uuid) returns boolean language sql stable security definer set search_path=public,pg_temp
as $$ select exists (select 1 from properties p where p.id = pid and
  (p.status = 'approved' or p.owner_id = auth.uid() or has_permission('properties.review'))) $$;

create function require_perm(p text) returns void language plpgsql security definer set search_path=public,pg_temp
as $$ begin if not has_permission(p) then raise exception 'permission denied: %', p using errcode='42501'; end if; end $$;

create function require_investor_verified() returns void language plpgsql security definer set search_path=public,pg_temp
as $$ begin
  if not exists (select 1 from users where id=auth.uid() and role_key='investor' and status='approved') then
    raise exception 'an approved investor account is required' using errcode='42501'; end if;
  if coalesce((select status from kyc_records where user_id=auth.uid() order by created_at desc limit 1),'pending') <> 'approved' then
    raise exception 'KYC verification is required' using errcode='42501'; end if;
end $$;

create function notify(uid uuid, t text, b text default '') returns void language sql security definer set search_path=public,pg_temp
as $$ insert into notifications(user_id,title,body) values (uid,t,b) $$;

-- New auth user -> application user. Privileged roles can never be self-selected.
create function handle_new_user() returns trigger language plpgsql security definer set search_path=public,pg_temp
as $$
declare r text := coalesce(new.raw_user_meta_data->>'role','investor');
begin
  if not exists (select 1 from roles where key=r and self_register) then r := 'investor'; end if;
  insert into users(id,email,phone,role_key) values (new.id,new.email,new.phone,r);
  insert into profiles(user_id,full_name) values (new.id, left(coalesce(new.raw_user_meta_data->>'full_name',''),120));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

create function sync_auth_user() returns trigger language plpgsql security definer set search_path=public,pg_temp
as $$ begin update users set email=new.email, phone=new.phone where id=new.id; return new; end $$;
create trigger on_auth_user_updated after update of email, phone on auth.users for each row execute function sync_auth_user();

create function touch_updated_at() returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
create trigger t_profiles before update on profiles for each row execute function touch_updated_at();
create trigger t_properties before update on properties for each row execute function touch_updated_at();
create trigger t_content before update on site_content for each row execute function touch_updated_at();

create function forbid_change() returns trigger language plpgsql
as $$ begin raise exception '% is append-only', tg_table_name using errcode='42501'; end $$;
create trigger append_only before update or delete on token_allocations for each row execute function forbid_change();
create trigger append_only before update or delete on wallet_transactions for each row execute function forbid_change();
create trigger append_only before update or delete on audit_logs for each row execute function forbid_change();

create function audit_row() returns trigger language plpgsql security definer set search_path=public,pg_temp
as $$
declare o jsonb := case when tg_op<>'INSERT' then to_jsonb(old) end;
        n jsonb := case when tg_op<>'DELETE' then to_jsonb(new) end;
begin
  insert into audit_logs(actor_id,action,table_name,row_id,old_data,new_data)
  values (auth.uid(), tg_op, tg_table_name,
    coalesce(n->>'id', o->>'id', n->>'key', o->>'key', n->>'user_id', o->>'user_id'), o, n);
  return coalesce(new,old);
end $$;
do $$ declare t text; begin
  foreach t in array array['users','staff_permissions','kyc_records','properties','apartments','investment_offers',
    'investment_applications','ownership_records','payment_requests','withdrawal_requests','seller_commissions',
    'sales_offers','site_content','system_settings'] loop
    execute format('create trigger audit after insert or update or delete on %I for each row execute function audit_row()', t);
  end loop;
end $$;

---------------- accounts
create function admin_set_account_status(target uuid, new_status account_status, reason text default null)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare r text;
begin
  perform require_perm('users.manage');
  if target = auth.uid() then raise exception 'you cannot change your own status'; end if;
  select role_key into r from users where id=target for update;
  if r is null then raise exception 'user not found'; end if;
  if r in ('super_admin','admin_staff') and my_role() <> 'super_admin' then
    raise exception 'only a super admin can manage staff' using errcode='42501'; end if;
  update users set status=new_status, status_reason=reason where id=target;
  perform notify(target, 'Account '||new_status, coalesce(reason,''));
end $$;

create function admin_set_staff(target uuid, perms text[]) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if coalesce(my_role(),'') <> 'super_admin' or my_status() <> 'approved' then
    raise exception 'super admin only' using errcode='42501'; end if;
  if target = auth.uid() or exists (select 1 from users where id=target and role_key='super_admin') then
    raise exception 'cannot modify a super admin'; end if;
  update users set role_key='admin_staff', status='approved' where id=target;
  if not found then raise exception 'user not found'; end if;
  delete from staff_permissions where user_id=target;
  insert into staff_permissions select target, unnest(perms);
end $$;

---------------- KYC
create function submit_kyc(p_legal_name text, p_document_type text, p_document_path text) returns uuid
language plpgsql security definer set search_path=public,pg_temp as $$
declare rid uuid;
begin
  if auth.uid() is null then raise exception 'sign in required' using errcode='42501'; end if;
  if split_part(p_document_path,'/',1) <> auth.uid()::text then
    raise exception 'document must be in your own folder' using errcode='42501'; end if;
  insert into kyc_records(user_id,legal_name,document_type,document_path)
  values (auth.uid(),p_legal_name,p_document_type,p_document_path) returning id into rid;
  return rid;
end $$;

create function review_kyc(p_id uuid, p_decision review_status, p_note text default null) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid;
begin
  perform require_perm('kyc.review');
  if p_decision = 'pending' then raise exception 'choose approve or reject'; end if;
  update kyc_records set status=p_decision, review_note=p_note, reviewed_by=auth.uid(), reviewed_at=now()
   where id=p_id and status='pending' returning user_id into uid;
  if uid is null then raise exception 'no pending record'; end if;
  if uid = auth.uid() then raise exception 'you cannot review your own KYC'; end if;
  perform notify(uid, 'KYC '||p_decision, coalesce(p_note,''));
end $$;

---------------- property verification
create function submit_property(p_id uuid) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if not owns_property(p_id) or my_status() <> 'approved' then raise exception 'not allowed' using errcode='42501'; end if;
  if not exists (select 1 from apartments where property_id=p_id) then
    raise exception 'add at least one building, floor and apartment first'; end if;
  if not exists (select 1 from property_documents where property_id=p_id) then
    raise exception 'upload at least one property document first'; end if;
  update properties set status='submitted', review_note=null where id=p_id and status in ('draft','rejected');
  if not found then raise exception 'only draft or rejected properties can be submitted'; end if;
end $$;

create function review_property(p_id uuid, p_decision property_status, p_note text default null) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare cur property_status; own uuid;
begin
  perform require_perm('properties.review');
  select status, owner_id into cur, own from properties where id=p_id for update;
  if not ((cur='submitted' and p_decision in ('approved','rejected'))
       or (cur='approved' and p_decision='suspended') or (cur='suspended' and p_decision in ('approved','rejected'))) then
    raise exception 'invalid transition % -> %', cur, p_decision; end if;
  update properties set status=p_decision, review_note=p_note, reviewed_by=auth.uid(), reviewed_at=now() where id=p_id;
  if p_decision <> 'approved' then update investment_offers set status='closed' where property_id=p_id and status='open'; end if;
  perform notify(own, 'Property '||p_decision, coalesce(p_note,''));
end $$;

create function set_apartment_availability(p_id uuid, p_value availability) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare pid uuid;
begin
  select property_id into pid from apartments where id=p_id;
  if pid is null or not ((owns_property(pid) and my_status()='approved') or has_permission('properties.review')) then
    raise exception 'not allowed' using errcode='42501'; end if;
  update apartments set availability=p_value where id=p_id;
end $$;

-- Aggregated interest for listers: no investor identities are disclosed.
create function property_interest() returns table(property_id uuid, title text, enquiries bigint, applications bigint, units_requested bigint, sales_offers bigint)
language sql stable security definer set search_path=public,pg_temp as $$
  select p.id, p.title,
    (select count(*) from enquiries e where e.property_id=p.id),
    (select count(*) from investment_applications a join investment_offers o on o.id=a.offer_id where o.property_id=p.id and a.status in ('pending','approved')),
    (select coalesce(sum(a.units),0)::bigint from investment_applications a join investment_offers o on o.id=a.offer_id where o.property_id=p.id and a.status in ('pending','approved')),
    (select count(*) from sales_offers s where s.property_id=p.id)
  from properties p where p.owner_id = auth.uid()
$$;

---------------- offers (tokenisation)
create function create_offer(p_property uuid, p_title text, p_total_units int, p_unit_price numeric, p_min_units int, p_structure text)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare rid uuid; cur char(3);
begin
  perform require_perm('offers.manage');
  select currency into cur from properties where id=p_property and status='approved';
  if cur is null then raise exception 'property must be approved first'; end if;
  insert into investment_offers(property_id,title,total_units,unit_price,min_units,currency,structure_description)
  values (p_property,p_title,p_total_units,p_unit_price,p_min_units,cur,p_structure) returning id into rid;
  return rid;
end $$;

create function open_offer(p_id uuid, p_legal_reference text) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
  perform require_perm('offers.manage');
  if length(trim(coalesce(p_legal_reference,''))) < 3 then raise exception 'a legal verification reference is required'; end if;
  update investment_offers o set status='open', legal_reference=p_legal_reference, legal_verified_by=auth.uid(), legal_verified_at=now()
   where o.id=p_id and o.status='draft' and exists (select 1 from properties p where p.id=o.property_id and p.status='approved');
  if not found then raise exception 'offer is not a draft on an approved property'; end if;
end $$;

create function close_offer(p_id uuid) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
  perform require_perm('offers.manage');
  update investment_offers set status='closed' where id=p_id and status='open';
  if not found then raise exception 'offer is not open'; end if;
end $$;

---------------- wallet (sandbox)
create function ensure_wallet(uid uuid, cur char(3)) returns wallets language plpgsql security definer set search_path=public,pg_temp as $$
declare w wallets;
begin
  insert into wallets(user_id,currency) values (uid,cur) on conflict (user_id,currency) do nothing;
  select * into w from wallets where user_id=uid and currency=cur for update;
  return w;
end $$;

create function request_deposit(p_amount numeric, p_currency text, p_reference text default '') returns uuid
language plpgsql security definer set search_path=public,pg_temp as $$
declare rid uuid;
begin
  perform require_investor_verified();
  if p_currency !~ '^[A-Z]{3}$' then raise exception 'invalid currency'; end if;
  insert into payment_requests(user_id,amount,currency,reference) values (auth.uid(),p_amount,p_currency,left(p_reference,200)) returning id into rid;
  return rid;
end $$;

create function review_deposit(p_id uuid, p_decision review_status, p_note text default null) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare r payment_requests; w wallets;
begin
  perform require_perm('wallet.manage');
  if p_decision='pending' then raise exception 'choose approve or reject'; end if;
  select * into r from payment_requests where id=p_id for update;
  if r.id is null or r.status<>'pending' then raise exception 'no pending request'; end if;
  if r.user_id = auth.uid() then raise exception 'you cannot review your own request'; end if;
  update payment_requests set status=p_decision, review_note=p_note, reviewed_by=auth.uid(), reviewed_at=now() where id=p_id;
  if p_decision='approved' then
    w := ensure_wallet(r.user_id, r.currency);
    update wallets set balance=balance+r.amount where id=w.id;
    insert into wallet_transactions(wallet_id,user_id,type,amount,currency,reference_id) values (w.id,r.user_id,'deposit',r.amount,r.currency,r.id);
  end if;
  perform notify(r.user_id, 'Sandbox deposit '||p_decision, coalesce(p_note,''));
end $$;

create function request_withdrawal(p_amount numeric, p_currency text, p_destination text) returns uuid
language plpgsql security definer set search_path=public,pg_temp as $$
declare rid uuid; w wallets;
begin
  perform require_investor_verified();
  if p_amount is null or p_amount <= 0 then raise exception 'amount must be positive'; end if;
  select * into w from wallets where user_id=auth.uid() and currency=p_currency for update;
  if w.id is null or w.balance < p_amount then raise exception 'insufficient available balance'; end if;
  update wallets set balance=balance-p_amount, held=held+p_amount where id=w.id;
  insert into withdrawal_requests(user_id,amount,currency,destination_note) values (auth.uid(),p_amount,p_currency,p_destination) returning id into rid;
  return rid;
end $$;

create function review_withdrawal(p_id uuid, p_decision review_status, p_note text default null) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare r withdrawal_requests; w wallets;
begin
  perform require_perm('wallet.manage');
  if p_decision='pending' then raise exception 'choose approve or reject'; end if;
  select * into r from withdrawal_requests where id=p_id for update;
  if r.id is null or r.status<>'pending' then raise exception 'no pending request'; end if;
  if r.user_id = auth.uid() then raise exception 'you cannot review your own request'; end if;
  update withdrawal_requests set status=p_decision, review_note=p_note, reviewed_by=auth.uid(), reviewed_at=now() where id=p_id;
  w := ensure_wallet(r.user_id, r.currency);
  if p_decision='approved' then
    update wallets set held=held-r.amount where id=w.id;
    insert into wallet_transactions(wallet_id,user_id,type,amount,currency,reference_id) values (w.id,r.user_id,'withdrawal',-r.amount,r.currency,r.id);
  else
    update wallets set held=held-r.amount, balance=balance+r.amount where id=w.id;
  end if;
  perform notify(r.user_id, 'Sandbox withdrawal '||p_decision, coalesce(p_note,''));
end $$;

---------------- applications and allocation
create function apply_investment(p_offer uuid, p_units int) returns uuid
language plpgsql security definer set search_path=public,pg_temp as $$
declare o investment_offers; w wallets; amt numeric(18,2); rid uuid; taken int;
begin
  perform require_investor_verified();
  select * into o from investment_offers where id=p_offer for update;
  if o.id is null or o.status<>'open' then raise exception 'offer is not open'; end if;
  if p_units is null or p_units < o.min_units then raise exception 'minimum is % units', o.min_units; end if;
  select coalesce(sum(units),0) into taken from ownership_records where offer_id=p_offer;
  if p_units > o.total_units - taken then raise exception 'not enough units remaining'; end if;
  amt := p_units * o.unit_price;
  select * into w from wallets where user_id=auth.uid() and currency=o.currency for update;
  if w.id is null or w.balance < amt then raise exception 'insufficient sandbox balance'; end if;
  update wallets set balance=balance-amt, held=held+amt where id=w.id;
  insert into investment_applications(offer_id,investor_id,units,amount,currency) values (p_offer,auth.uid(),p_units,amt,o.currency) returning id into rid;
  return rid;
end $$;

create function cancel_application(p_id uuid) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare a investment_applications;
begin
  select * into a from investment_applications where id=p_id for update;
  if a.id is null or a.investor_id is distinct from auth.uid() then raise exception 'not allowed' using errcode='42501'; end if;
  if a.status<>'pending' then raise exception 'only pending applications can be cancelled'; end if;
  update investment_applications set status='cancelled' where id=p_id;
  update wallets set held=held-a.amount, balance=balance+a.amount where user_id=a.investor_id and currency=a.currency;
end $$;

create function review_application(p_id uuid, p_decision application_status, p_note text default null) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare a investment_applications; o investment_offers; w wallets; taken int; offer_id_ uuid;
begin
  perform require_perm('applications.review');
  if p_decision not in ('approved','rejected') then raise exception 'choose approve or reject'; end if;
  select offer_id into offer_id_ from investment_applications where id=p_id;
  select * into o from investment_offers where id=offer_id_ for update;  -- serialises allocation per offer
  select * into a from investment_applications where id=p_id for update;
  if a.id is null or a.status<>'pending' then raise exception 'no pending application'; end if;
  if a.investor_id = auth.uid() then raise exception 'you cannot review your own application'; end if;
  w := ensure_wallet(a.investor_id, a.currency);
  if p_decision='approved' then
    if o.status='draft' then raise exception 'offer not legally verified'; end if;
    if (select status from users where id=a.investor_id) <> 'approved' then raise exception 'investor account is not approved'; end if;
    select coalesce(sum(units),0) into taken from ownership_records where offer_id=a.offer_id;
    if taken + a.units > o.total_units then raise exception 'allocation would exceed eligible units'; end if;
    update wallets set held=held-a.amount where id=w.id;
    insert into wallet_transactions(wallet_id,user_id,type,amount,currency,reference_id) values (w.id,a.investor_id,'investment',-a.amount,a.currency,a.id);
    insert into token_allocations(offer_id,investor_id,application_id,entry_type,units,recorded_by) values (a.offer_id,a.investor_id,a.id,'issue',a.units,auth.uid());
    insert into ownership_records(offer_id,investor_id,units) values (a.offer_id,a.investor_id,a.units)
      on conflict (offer_id,investor_id) do update set units=ownership_records.units+excluded.units, updated_at=now();
  else
    update wallets set held=held-a.amount, balance=balance+a.amount where id=w.id;
  end if;
  update investment_applications set status=p_decision, note=p_note, reviewed_by=auth.uid(), reviewed_at=now() where id=p_id;
  perform notify(a.investor_id, 'Investment application '||p_decision, coalesce(p_note,''));
end $$;

create function refund_application(p_id uuid, p_note text default null) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare a investment_applications; w wallets;
begin
  perform require_perm('applications.review'); perform require_perm('wallet.manage');
  select * into a from investment_applications where id=p_id for update;
  if a.id is null or a.status<>'approved' then raise exception 'only approved applications can be refunded'; end if;
  if a.investor_id = auth.uid() then raise exception 'you cannot refund yourself'; end if;
  update ownership_records set units=units-a.units, updated_at=now() where offer_id=a.offer_id and investor_id=a.investor_id;
  insert into token_allocations(offer_id,investor_id,application_id,entry_type,units,recorded_by) values (a.offer_id,a.investor_id,a.id,'cancel',-a.units,auth.uid());
  w := ensure_wallet(a.investor_id,a.currency);
  update wallets set balance=balance+a.amount where id=w.id;
  insert into wallet_transactions(wallet_id,user_id,type,amount,currency,reference_id) values (w.id,a.investor_id,'refund',a.amount,a.currency,a.id);
  update investment_applications set status='refunded', note=p_note, reviewed_by=auth.uid(), reviewed_at=now() where id=p_id;
  perform notify(a.investor_id,'Investment refunded (sandbox)',coalesce(p_note,''));
end $$;

-- Pro-rata by units currently held. Rounded down per holder, so never pays more than the total.
create function record_rental_income(p_offer uuid, p_period text, p_total numeric) returns int
language plpgsql security definer set search_path=public,pg_temp as $$
declare o investment_offers; h record; amt numeric(18,2); n int := 0; w wallets; rid uuid;
begin
  perform require_perm('applications.review'); perform require_perm('wallet.manage');
  select * into o from investment_offers where id=p_offer for update;
  if o.id is null or o.status='draft' then raise exception 'offer not found or not verified'; end if;
  if p_total is null or p_total <= 0 then raise exception 'amount must be positive'; end if;
  for h in select investor_id, units from ownership_records where offer_id=p_offer and units>0 loop
    amt := trunc(p_total * h.units / o.total_units, 2);
    continue when amt <= 0;
    insert into rental_income_records(offer_id,investor_id,period,units,amount,currency) values (p_offer,h.investor_id,p_period,h.units,amt,o.currency) returning id into rid;
    w := ensure_wallet(h.investor_id,o.currency);
    update wallets set balance=balance+amt where id=w.id;
    insert into wallet_transactions(wallet_id,user_id,type,amount,currency,reference_id) values (w.id,h.investor_id,'rental_income',amt,o.currency,rid);
    perform notify(h.investor_id,'Rental income recorded (sandbox)',p_period);
    n := n+1;
  end loop;
  return n;
end $$;

---------------- enquiries, sales negotiation, commissions
create function submit_enquiry(p_property uuid, p_name text, p_email text, p_message text) returns uuid
language plpgsql security definer set search_path=public,pg_temp as $$
declare rid uuid; own uuid;
begin
  if (select count(*) from enquiries where lower(email)=lower(p_email) and created_at > now()-interval '1 hour') >= 5 then
    raise exception 'too many enquiries, try again later'; end if;
  if p_property is not null then
    select owner_id into own from properties where id=p_property and status='approved';
    if own is null then raise exception 'property not available'; end if;
  end if;
  insert into enquiries(property_id,user_id,name,email,message)
  values (p_property,(select id from users where id=auth.uid()),p_name,p_email,p_message) returning id into rid;
  if own is not null then perform notify(own,'New enquiry',left(p_message,140)); end if;
  return rid;
end $$;

create function make_sales_offer(p_apartment uuid, p_amount numeric, p_message text default '') returns uuid
language plpgsql security definer set search_path=public,pg_temp as $$
declare rid uuid; a apartments; own uuid;
begin
  if my_status() is distinct from 'approved' then raise exception 'an approved account is required' using errcode='42501'; end if;
  select * into a from apartments where id=p_apartment and availability='available';
  select owner_id into own from properties where id=a.property_id and status='approved';
  if own is null then raise exception 'apartment not available'; end if;
  if own = auth.uid() then raise exception 'you cannot offer on your own listing'; end if;
  insert into sales_offers(apartment_id,property_id,buyer_id,amount,message) values (a.id,a.property_id,auth.uid(),p_amount,p_message) returning id into rid;
  perform notify(own,'New offer on unit '||a.unit_number,p_amount::text);
  return rid;
end $$;

-- action: counter | accept | reject (lister); accept_counter | withdraw (buyer)
create function respond_sales_offer(p_id uuid, p_action text, p_amount numeric default null) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare s sales_offers; lister boolean;
begin
  select * into s from sales_offers where id=p_id for update;
  if s.id is null or my_status() is distinct from 'approved' then raise exception 'not allowed' using errcode='42501'; end if;
  lister := owns_property(s.property_id);
  if not lister and s.buyer_id <> auth.uid() then raise exception 'not allowed' using errcode='42501'; end if;
  if s.status not in ('open','countered') then raise exception 'offer is closed'; end if;
  if lister and p_action='counter' and p_amount > 0 then update sales_offers set counter_amount=p_amount,status='countered',updated_at=now() where id=p_id;
  elsif lister and p_action='accept' and s.status='open' then update sales_offers set status='accepted',updated_at=now() where id=p_id;
  elsif lister and p_action='reject' then update sales_offers set status='rejected',updated_at=now() where id=p_id;
  elsif not lister and p_action='accept_counter' and s.status='countered' then update sales_offers set amount=s.counter_amount,status='accepted',updated_at=now() where id=p_id;
  elsif not lister and p_action='withdraw' then update sales_offers set status='withdrawn',updated_at=now() where id=p_id;
  else raise exception 'action % is not allowed here', p_action; end if;
  if p_action in ('accept','accept_counter') then
    update apartments set availability='reserved' where id=s.apartment_id and availability='available';
    if not found then raise exception 'apartment is no longer available'; end if;
  end if;
  perform notify(case when lister then s.buyer_id else (select owner_id from properties where id=s.property_id) end, 'Offer update: '||p_action);
end $$;

create function record_commission(p_sales_offer uuid, p_rate numeric) returns uuid
language plpgsql security definer set search_path=public,pg_temp as $$
declare s sales_offers; p properties; rid uuid;
begin
  perform require_perm('commissions.manage');
  select * into s from sales_offers where id=p_sales_offer and status='accepted';
  if s.id is null then raise exception 'offer is not accepted'; end if;
  select * into p from properties where id=s.property_id;
  if (select role_key from users where id=p.owner_id) <> 'seller' then raise exception 'listing is not by a seller/broker'; end if;
  insert into seller_commissions(seller_id,sales_offer_id,rate_percent,amount,currency)
  values (p.owner_id,s.id,p_rate,round(s.amount*p_rate/100,2),p.currency) returning id into rid;
  return rid;
end $$;

create function set_commission_status(p_id uuid, p_status text) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
  perform require_perm('commissions.manage');
  update seller_commissions set status=p_status where id=p_id and
    ((status='pending' and p_status in ('approved','cancelled')) or (status='approved' and p_status in ('paid','cancelled')));
  if not found then raise exception 'invalid commission transition'; end if;
end $$;

---------------- support, admin reports
create function set_ticket_status(p_id uuid, p_status text) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid;
begin
  perform require_perm('support.manage');
  update support_tickets set status=p_status where id=p_id returning user_id into uid;
  if uid is null then raise exception 'ticket not found'; end if;
  perform notify(uid,'Support ticket '||replace(p_status,'_',' '));
end $$;

create function admin_send_notification(p_user uuid, p_title text, p_body text) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
  perform require_perm('support.manage');
  if length(trim(p_title)) < 2 then raise exception 'title required'; end if;
  perform notify(p_user,p_title,p_body);
end $$;

create function admin_report() returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
  perform require_perm('reports.read');
  return jsonb_build_object(
    'users_by_role', (select coalesce(jsonb_object_agg(role_key,n),'{}') from (select role_key,count(*) n from users group by 1) x),
    'properties_by_status', (select coalesce(jsonb_object_agg(status,n),'{}') from (select status,count(*) n from properties group by 1) x),
    'applications_by_status', (select coalesce(jsonb_object_agg(status,n),'{}') from (select status,count(*) n from investment_applications group by 1) x),
    'pending', jsonb_build_object(
       'accounts',(select count(*) from users where status='pending'),
       'kyc',(select count(*) from kyc_records where status='pending'),
       'properties',(select count(*) from properties where status='submitted'),
       'applications',(select count(*) from investment_applications where status='pending'),
       'deposits',(select count(*) from payment_requests where status='pending'),
       'withdrawals',(select count(*) from withdrawal_requests where status='pending'),
       'tickets',(select count(*) from support_tickets where status in ('open','in_progress'))));
end $$;
