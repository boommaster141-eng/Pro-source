-- Pricing, valuation, portfolio and return engines. All money maths runs here, on recorded data only.
-- Apply after 0004. Sandbox records only: nothing here moves money.

alter table apartments add column selling_price numeric(18,2) check (selling_price > 0);
alter table investment_offers add column property_share_pct numeric(7,4)
  check (property_share_pct > 0 and property_share_pct <= 100);

---------------- price history
create table price_history (
  id bigint generated always as identity primary key,
  property_id uuid not null references properties(id) on delete cascade,
  apartment_id uuid,
  offer_id uuid,
  field text not null check (field in ('unit_price','selling_price','offer_unit_price')),
  old_value numeric(18,2),
  new_value numeric(18,2),
  reason text not null default '',
  changed_by uuid,
  created_at timestamptz not null default now()
);
create index on price_history(property_id, created_at desc);

create function log_apartment_price() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare why text := coalesce(current_setting('app.price_reason', true), '');
begin
  -- the asking (selling) price is set by administrators only; auth.uid() is null for database owners
  if auth.uid() is not null and not has_permission('properties.review')
     and new.selling_price is distinct from (case when tg_op='UPDATE' then old.selling_price end) then
    raise exception 'only an administrator can set the selling price' using errcode='42501'; end if;
  if tg_op='UPDATE' then
    if new.price is distinct from old.price then
      insert into price_history(property_id,apartment_id,field,old_value,new_value,reason,changed_by)
      values (new.property_id,new.id,'unit_price',old.price,new.price,why,auth.uid()); end if;
    if new.selling_price is distinct from old.selling_price then
      insert into price_history(property_id,apartment_id,field,old_value,new_value,reason,changed_by)
      values (new.property_id,new.id,'selling_price',old.selling_price,new.selling_price,why,auth.uid()); end if;
  end if;
  return new;
end $$;
create trigger price_log before insert or update on apartments for each row execute function log_apartment_price();

create function admin_set_apartment_pricing(p_id uuid, p_price numeric, p_selling numeric, p_reason text) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  perform require_perm('properties.review');
  if length(trim(coalesce(p_reason,''))) < 3 then raise exception 'a reason is required for a price change'; end if;
  perform set_config('app.price_reason', left(p_reason,300), true);
  update apartments set price=p_price, selling_price=p_selling where id=p_id;
  if not found then raise exception 'apartment not found'; end if;
end $$;

-- Existing applications keep the amount they were made at; only new ones use the new price.
create function admin_set_offer_price(p_offer uuid, p_price numeric, p_reason text, p_legal_reference text default null) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare o investment_offers;
begin
  perform require_perm('offers.manage');
  if p_price is null or p_price <= 0 then raise exception 'price must be positive'; end if;
  if length(trim(coalesce(p_reason,''))) < 3 then raise exception 'a reason is required for a price change'; end if;
  select * into o from investment_offers where id=p_offer for update;
  if o.id is null or o.status='closed' then raise exception 'only draft or open offers can be repriced'; end if;
  if o.status='open' and length(trim(coalesce(p_legal_reference,''))) < 3 then
    raise exception 'an open offer needs a new legal verification reference to change its price'; end if;
  update investment_offers set unit_price=p_price,
    legal_reference = case when o.status='open' then p_legal_reference else legal_reference end,
    legal_verified_by = case when o.status='open' then auth.uid() else legal_verified_by end,
    legal_verified_at = case when o.status='open' then now() else legal_verified_at end
  where id=p_offer;
  insert into price_history(property_id,offer_id,field,old_value,new_value,reason,changed_by)
  values (o.property_id,o.id,'offer_unit_price',o.unit_price,p_price,left(p_reason,300),auth.uid());
end $$;

---------------- valuations
create table valuations (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id),
  value numeric(18,2) not null check (value > 0),
  currency char(3) not null,
  valuation_date date not null,
  method text not null check (method in ('independent_appraisal','comparable_sales','income','cost','other')),
  source text not null check (length(trim(source)) between 3 and 300),
  note text not null default '' check (length(note) <= 2000),
  recorded_by uuid not null references users(id),
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  void_reason text
);
create index on valuations(property_id, valuation_date desc, created_at desc);

-- A valuation is never edited or deleted; a wrong one is voided once, with a reason.
create function guard_valuation() returns trigger language plpgsql as $$
begin
  if tg_op='UPDATE' and old.voided_at is null and new.voided_at is not null
     and (to_jsonb(new)-'voided_at'-'void_reason') = (to_jsonb(old)-'voided_at'-'void_reason') then return new; end if;
  raise exception 'valuations are append-only';
end $$;
create trigger append_only before update or delete on valuations for each row execute function guard_valuation();
create trigger audit after insert or update on valuations for each row execute function audit_row();

create function record_valuation(p_property uuid, p_value numeric, p_date date, p_method text, p_source text, p_note text default '') returns uuid
language plpgsql security definer set search_path=public,pg_temp as $$
declare cur char(3); rid uuid;
begin
  perform require_perm('properties.review');
  select currency into cur from properties where id=p_property and status in ('approved','suspended');
  if cur is null then raise exception 'only verified properties can be valued'; end if;
  if p_date is null or p_date > current_date then raise exception 'valuation date cannot be in the future'; end if;
  insert into valuations(property_id,value,currency,valuation_date,method,source,note,recorded_by)
  values (p_property,p_value,cur,p_date,p_method,p_source,coalesce(p_note,''),auth.uid()) returning id into rid;
  return rid;
end $$;

create function void_valuation(p_id uuid, p_reason text) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
  perform require_perm('properties.review');
  if length(trim(coalesce(p_reason,''))) < 3 then raise exception 'a reason is required'; end if;
  update valuations set voided_at=now(), void_reason=left(p_reason,300) where id=p_id and voided_at is null;
  if not found then raise exception 'valuation not found or already voided'; end if;
end $$;

create function set_offer_share(p_offer uuid, p_pct numeric) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare pid uuid; others numeric;
begin
  perform require_perm('offers.manage');
  select property_id into pid from investment_offers where id=p_offer;
  if pid is null then raise exception 'offer not found'; end if;
  perform 1 from properties where id=pid for update;
  select coalesce(sum(property_share_pct),0) into others from investment_offers where property_id=pid and id<>p_offer;
  if others + coalesce(p_pct,0) > 100 then raise exception 'offers on one property cannot cover more than 100%% of it'; end if;
  update investment_offers set property_share_pct=p_pct where id=p_offer;
end $$;

-- Value per unit = latest valid valuation x share of the property covered by the offer / units.
-- Null (not zero) when either input has not been recorded.
create function offer_unit_value(p_offer uuid, out unit_value numeric, out valuation_date date, out method text)
language sql stable security definer set search_path=public,pg_temp as $$
  select round(v.value * o.property_share_pct / 100 / o.total_units, 6), v.valuation_date, v.method
  from investment_offers o
  left join lateral (select * from valuations v where v.property_id=o.property_id and v.currency=o.currency and v.voided_at is null
                     order by v.valuation_date desc, v.created_at desc limit 1) v on true
  where o.id=p_offer
$$;

---------------- portfolio and return engines
-- Cost = approved (not refunded) applications. Distributions = recorded rental income.
-- Current value, gains and returns are null until a valuation and share exist.
create function positions(p_investor uuid) returns table(
  offer_id uuid, property_id uuid, property_title text, offer_title text, currency char(3), units int, total_units int,
  cost numeric, unit_value numeric, current_value numeric, valuation_date date, valuation_method text,
  distributions numeric, unrealised_gain numeric, total_return numeric, total_return_pct numeric,
  holding_days int, annualised_pct numeric)
language sql stable security definer set search_path=public,pg_temp as $$
  with held as (
    select o.id, o.property_id, p.title as ptitle, o.title as otitle, o.currency, o.total_units,
      coalesce((select r.units from ownership_records r where r.offer_id=o.id and r.investor_id=p_investor),0) as units,
      coalesce((select sum(a.amount) from investment_applications a where a.offer_id=o.id and a.investor_id=p_investor and a.status='approved'),0) as cost,
      coalesce((select sum(i.amount) from rental_income_records i where i.offer_id=o.id and i.investor_id=p_investor),0) as dist,
      -- cost-weighted age of the money still invested
      (select floor(sum(a.amount * extract(epoch from now()-a.reviewed_at)) / nullif(sum(a.amount),0) / 86400)::int
         from investment_applications a where a.offer_id=o.id and a.investor_id=p_investor and a.status='approved') as days
    from investment_offers o join properties p on p.id=o.property_id
  ), valued as (
    select h.*, v.unit_value, round(h.units * v.unit_value, 2) as value, v.valuation_date, v.method
    from held h cross join lateral offer_unit_value(h.id) v
    where h.units > 0 or h.dist > 0
  )
  select id, property_id, ptitle, otitle, currency, units, total_units, cost, unit_value,
    case when units=0 then 0 else value end, valuation_date, method, dist,
    case when units=0 then 0 else value - cost end,
    case when units=0 then dist else value - cost + dist end,
    case when cost>0 and value is not null then round(100*(value - cost + dist)/cost, 2) end,
    days,
    case when cost>0 and value is not null and days>=365 and value+dist>0
         then round(((power(((value+dist)/cost)::float8, 365.0/days) - 1)*100)::numeric, 2) end
  from valued order by ptitle, otitle
$$;

create function my_portfolio() returns table(
  offer_id uuid, property_id uuid, property_title text, offer_title text, currency char(3), units int, total_units int,
  cost numeric, unit_value numeric, current_value numeric, valuation_date date, valuation_method text,
  distributions numeric, unrealised_gain numeric, total_return numeric, total_return_pct numeric,
  holding_days int, annualised_pct numeric)
language sql stable security definer set search_path=public,pg_temp as $$
  select * from positions(auth.uid()) where auth.uid() is not null
$$;

-- Platform totals per currency (never added across currencies). valued_* cover only positions that have a valuation.
create function platform_portfolio() returns table(currency char(3), investors bigint, positions_held bigint, cost numeric,
  valued_cost numeric, valued_value numeric, unvalued_positions bigint, distributions numeric)
language plpgsql stable security definer set search_path=public,pg_temp as $$
#variable_conflict use_column
begin
  perform require_perm('reports.read');
  return query
    with pos as (
      select h.investor_id, x.* from (select investor_id from ownership_records union select investor_id from rental_income_records) h
      cross join lateral positions(h.investor_id) x)
    select currency, count(distinct investor_id), count(*) filter (where units>0), sum(cost),
      coalesce(sum(cost) filter (where current_value is not null),0), coalesce(sum(current_value),0),
      count(*) filter (where current_value is null), sum(distributions)
    from pos group by currency order by currency;
end $$;

-- Pure arithmetic on the caller's own assumptions. Not a forecast, not stored.
create function illustrative_scenario(p_amount numeric, p_yield_pct numeric, p_growth_pct numeric, p_years int)
returns table(year int, value numeric, distributions_to_date numeric, total numeric)
language plpgsql immutable as $$
declare v numeric := p_amount; d numeric := 0;
begin
  if p_amount is null or p_yield_pct is null or p_growth_pct is null or p_years is null
     or p_amount <= 0 or p_amount > 1000000000 or p_yield_pct not between 0 and 30
     or p_growth_pct not between -50 and 30 or p_years not between 1 and 30 then
    raise exception 'enter an amount, yield 0-30%%, value change -50 to 30%% and 1-30 years'; end if;
  for i in 1..p_years loop
    d := d + v * p_yield_pct / 100;          -- distributions are not reinvested
    v := v * (1 + p_growth_pct / 100);
    year := i; value := round(v,2); distributions_to_date := round(d,2); total := round(v+d,2);
    return next;
  end loop;
end $$;

---------------- access
alter table price_history enable row level security;
alter table valuations enable row level security;
revoke all on price_history, valuations from anon, authenticated;
grant select on price_history to authenticated;
grant select on valuations to anon, authenticated;
create policy read on price_history for select to authenticated
  using (has_permission('properties.review') or has_permission('offers.manage') or owns_property(property_id));
create policy read on valuations for select using (can_view_property(property_id));

revoke execute on function log_apartment_price(), guard_valuation(), offer_unit_value(uuid), positions(uuid),
  admin_set_apartment_pricing(uuid,numeric,numeric,text), admin_set_offer_price(uuid,numeric,text,text),
  record_valuation(uuid,numeric,date,text,text,text), void_valuation(uuid,text), set_offer_share(uuid,numeric),
  my_portfolio(), platform_portfolio(), illustrative_scenario(numeric,numeric,numeric,int) from public, anon, authenticated;
grant execute on function admin_set_apartment_pricing(uuid,numeric,numeric,text), admin_set_offer_price(uuid,numeric,text,text),
  record_valuation(uuid,numeric,date,text,text,text), void_valuation(uuid,text), set_offer_share(uuid,numeric),
  my_portfolio(), platform_portfolio() to authenticated;
grant execute on function illustrative_scenario(numeric,numeric,numeric,int) to anon, authenticated;

-- Derived price per unit for offers the caller may see (open offers, own properties, or staff).
create function offer_values() returns table(offer_id uuid, property_title text, offer_title text, status offer_status, currency char(3),
  total_units int, unit_price numeric, property_share_pct numeric, unit_value numeric, valuation_date date, valuation_method text)
language sql stable security definer set search_path=public,pg_temp as $$
  select o.id, p.title, o.title, o.status, o.currency, o.total_units, o.unit_price, o.property_share_pct, v.unit_value, v.valuation_date, v.method
  from investment_offers o join properties p on p.id=o.property_id cross join lateral offer_unit_value(o.id) v
  where (o.status='open' and p.status='approved') or owns_property(p.id) or has_permission('offers.manage') or has_permission('properties.review')
  order by p.title, o.title
$$;
revoke execute on function offer_values() from public, anon, authenticated;
grant execute on function offer_values() to authenticated;
