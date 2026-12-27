-- Deny by default: strip Supabase's default grants, then grant the minimum.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname='public' loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

-- Helper predicates used inside policies.
grant execute on function has_permission(text), owns_property(uuid), can_edit_property(uuid), can_view_property(uuid), my_role(), my_status()
  to anon, authenticated;
grant execute on function submit_enquiry(uuid,text,text,text) to anon, authenticated;
grant execute on function
  admin_set_account_status(uuid,account_status,text), admin_set_staff(uuid,text[]), submit_kyc(text,text,text),
  review_kyc(uuid,review_status,text), submit_property(uuid), review_property(uuid,property_status,text),
  set_apartment_availability(uuid,availability), property_interest(), create_offer(uuid,text,int,numeric,int,text),
  open_offer(uuid,text), close_offer(uuid), request_deposit(numeric,text,text), review_deposit(uuid,review_status,text),
  request_withdrawal(numeric,text,text), review_withdrawal(uuid,review_status,text), apply_investment(uuid,int),
  cancel_application(uuid), review_application(uuid,application_status,text), refund_application(uuid,text),
  record_rental_income(uuid,text,numeric), make_sales_offer(uuid,numeric,text), respond_sales_offer(uuid,text,numeric),
  record_commission(uuid,numeric), set_commission_status(uuid,text), set_ticket_status(uuid,text),
  admin_send_notification(uuid,text,text), admin_report()
  to authenticated;

-- reference data
grant select on roles, destinations to anon, authenticated;
grant select on permissions to authenticated;
create policy read on roles for select using (true);
create policy read on permissions for select using (true);
create policy read on destinations for select using (true);
grant insert, update, delete on destinations to authenticated;
create policy manage on destinations for all to authenticated using (has_permission('content.manage')) with check (has_permission('content.manage'));

-- accounts
grant select on users, staff_permissions, profiles, kyc_records to authenticated;
create policy read on users for select to authenticated using (id=auth.uid() or has_permission('users.manage') or has_permission('kyc.review'));
create policy read on staff_permissions for select to authenticated using (user_id=auth.uid() or my_role()='super_admin');
create policy read on profiles for select to authenticated using (user_id=auth.uid() or has_permission('users.manage') or has_permission('kyc.review'));
grant update (full_name, contact_phone, country, company_name, bio) on profiles to authenticated;
create policy upd on profiles for update to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
create policy read on kyc_records for select to authenticated using (user_id=auth.uid() or has_permission('kyc.review'));

-- properties
grant select on properties, buildings, floors, apartments, rooms, property_assets to anon, authenticated;
create policy read on properties for select using (status='approved' or owner_id=auth.uid() or has_permission('properties.review'));
grant insert (destination_slug,title,description,address,property_type,currency,total_valuation,legal_structure) on properties to authenticated;
grant update (destination_slug,title,description,address,property_type,currency,total_valuation,legal_structure) on properties to authenticated;
grant delete on properties to authenticated;
create policy ins on properties for insert to authenticated with check (owner_id=auth.uid() and my_role() in ('owner','seller') and my_status()='approved' and status='draft');
create policy upd on properties for update to authenticated using (can_edit_property(id)) with check (can_edit_property(id));
create policy del on properties for delete to authenticated using (owner_id=auth.uid() and status='draft');

do $$ declare t text; begin
  foreach t in array array['buildings','floors','apartments','rooms','property_assets'] loop
    execute format('create policy read on %I for select using (can_view_property(property_id))', t);
    execute format('create policy ins on %I for insert to authenticated with check (can_edit_property(property_id))', t);
    execute format('create policy upd on %I for update to authenticated using (can_edit_property(property_id)) with check (can_edit_property(property_id))', t);
    execute format('create policy del on %I for delete to authenticated using (can_edit_property(property_id))', t);
    execute format('grant insert, update, delete on %I to authenticated', t);
  end loop;
end $$;

grant select, delete on property_documents to authenticated;
grant insert (property_id,doc_type,storage_path,title) on property_documents to authenticated;
create policy read on property_documents for select to authenticated using (owns_property(property_id) or has_permission('properties.review'));
create policy ins on property_documents for insert to authenticated with check (can_edit_property(property_id) and uploaded_by=auth.uid());
create policy del on property_documents for delete to authenticated using (can_edit_property(property_id));

-- tokenisation: read only, writes through RPCs
grant select on investment_offers to anon, authenticated;
create policy read on investment_offers for select using (
  (status='open' and exists (select 1 from properties p where p.id=property_id and p.status='approved'))
  or owns_property(property_id) or has_permission('offers.manage') or has_permission('applications.review'));
grant select on investment_applications, token_allocations, ownership_records, rental_income_records to authenticated;
create policy read on investment_applications for select to authenticated using (investor_id=auth.uid() or has_permission('applications.review'));
create policy read on token_allocations for select to authenticated using (investor_id=auth.uid() or has_permission('applications.review'));
create policy read on ownership_records for select to authenticated using (investor_id=auth.uid() or has_permission('applications.review'));
create policy read on rental_income_records for select to authenticated using (investor_id=auth.uid() or has_permission('applications.review'));
-- an investor keeps sight of offers they hold or applied to after the offer closes
create function has_position(oid uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as
$$ select exists (select 1 from investment_applications where offer_id=oid and investor_id=auth.uid()) $$;
revoke execute on function has_position(uuid) from public; grant execute on function has_position(uuid) to anon, authenticated;
create policy read_held on investment_offers for select to authenticated using (has_position(id));

-- wallet: read only
grant select on wallets, wallet_transactions, payment_requests, withdrawal_requests to authenticated;
create policy read on wallets for select to authenticated using (user_id=auth.uid() or has_permission('wallet.manage'));
create policy read on wallet_transactions for select to authenticated using (user_id=auth.uid() or has_permission('wallet.manage'));
create policy read on payment_requests for select to authenticated using (user_id=auth.uid() or has_permission('wallet.manage'));
create policy read on withdrawal_requests for select to authenticated using (user_id=auth.uid() or has_permission('wallet.manage'));

-- sales
grant select on enquiries to authenticated;
grant update (status, notes) on enquiries to authenticated;
create policy read on enquiries for select to authenticated using (owns_property(property_id) or has_permission('support.manage'));
create policy upd on enquiries for update to authenticated using (owns_property(property_id) or has_permission('support.manage'))
  with check (owns_property(property_id) or has_permission('support.manage'));
-- lead notes are private to the lister: enquirers have no update right and notes are written only by listers/staff
grant select on sales_offers, seller_commissions to authenticated;
create policy read on sales_offers for select to authenticated using (buyer_id=auth.uid() or owns_property(property_id) or has_permission('commissions.manage'));
create policy read on seller_commissions for select to authenticated using (seller_id=auth.uid() or has_permission('commissions.manage'));

-- notifications and support
grant select on notifications to authenticated;
grant update (read_at) on notifications to authenticated;
create policy read on notifications for select to authenticated using (user_id=auth.uid());
create policy upd on notifications for update to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());

grant select on support_tickets, support_messages to authenticated;
grant insert (subject, body) on support_tickets to authenticated;
grant insert (ticket_id, body) on support_messages to authenticated;
create policy read on support_tickets for select to authenticated using (user_id=auth.uid() or has_permission('support.manage'));
create policy ins on support_tickets for insert to authenticated with check (user_id=auth.uid() and status='open');
create policy read on support_messages for select to authenticated using (exists (select 1 from support_tickets t where t.id=ticket_id and (t.user_id=auth.uid() or has_permission('support.manage'))));
create policy ins on support_messages for insert to authenticated with check (author_id=auth.uid() and exists (select 1 from support_tickets t where t.id=ticket_id and (t.user_id=auth.uid() or has_permission('support.manage'))));

-- governance
grant select on audit_logs to authenticated;
create policy read on audit_logs for select to authenticated using (has_permission('audit.read'));
grant select on site_content, system_settings to anon, authenticated;
grant insert, update, delete on site_content, system_settings to authenticated;
create policy read on site_content for select using (true);
create policy manage on site_content for all to authenticated using (has_permission('content.manage')) with check (has_permission('content.manage'));
create policy read on system_settings for select using (is_public or has_permission('settings.manage'));
create policy manage on system_settings for all to authenticated using (has_permission('settings.manage')) with check (has_permission('settings.manage'));

-- live notification badge
do $$ begin
  if exists (select 1 from pg_publication where pubname='supabase_realtime') then
    alter publication supabase_realtime add table notifications;
  end if;
end $$;
