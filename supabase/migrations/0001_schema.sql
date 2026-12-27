-- Core schema. Only reference data is inserted (roles, permissions, destinations). No listings.
create type account_status as enum ('pending','approved','rejected','suspended');
create type review_status as enum ('pending','approved','rejected');
create type property_status as enum ('draft','submitted','approved','rejected','suspended');
create type availability as enum ('available','reserved','sold','unavailable');
create type offer_status as enum ('draft','open','closed');
create type application_status as enum ('pending','approved','rejected','cancelled','refunded');
create type room_type as enum ('living','bedroom','kitchen','bathroom','balcony','other');

create table roles (
  key text primary key,
  label text not null,
  self_register boolean not null default false
);
insert into roles values ('investor','Investor',true),('owner','Property Owner',true),
  ('seller','Seller / Broker',true),('admin_staff','Admin Staff',false),('super_admin','Super Admin',false);

create table permissions (key text primary key, label text not null);
insert into permissions values ('users.manage','Manage users'),('kyc.review','Review KYC'),
  ('properties.review','Verify and manage properties'),('offers.manage','Manage investment offers'),
  ('applications.review','Review applications and allocations'),('wallet.manage','Wallet, deposits, withdrawals'),
  ('commissions.manage','Manage commissions'),('support.manage','Support and enquiries'),
  ('content.manage','Website content'),('settings.manage','System settings'),
  ('audit.read','Read audit logs'),('reports.read','Reports');

create table users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  phone text,
  role_key text not null default 'investor' references roles(key),
  status account_status not null default 'pending',
  status_reason text,
  created_at timestamptz not null default now()
);
create index on users(role_key);
create index on users(status);

create table staff_permissions (
  user_id uuid not null references users(id) on delete cascade,
  permission text not null references permissions(key),
  primary key (user_id, permission)
);

create table profiles (
  user_id uuid primary key references users(id) on delete cascade,
  full_name text not null default '' check (length(full_name) <= 120),
  contact_phone text check (length(contact_phone) <= 30),
  country text check (length(country) <= 80),
  company_name text check (length(company_name) <= 160),
  bio text check (length(bio) <= 1000),
  updated_at timestamptz not null default now()
);

create table kyc_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  legal_name text not null check (length(trim(legal_name)) between 2 and 160),
  document_type text not null check (document_type in ('passport','national_id','driving_licence','company_registration')),
  document_path text not null,
  status review_status not null default 'pending',
  review_note text,
  reviewed_by uuid references users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index on kyc_records(user_id);
create unique index one_pending_kyc on kyc_records(user_id) where status = 'pending';

create table destinations (
  slug text primary key check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  country text not null,
  style text not null check (style in ('dubai','milan','rome','tokyo','shanghai')),
  tagline text not null default '',
  sort int not null default 0
);
insert into destinations values
  ('dubai','Dubai','United Arab Emirates','dubai','Desert skyline, supertall spire and waterfront',1),
  ('milan','Milan','Italy','milan','Cathedral spires and contemporary towers',2),
  ('rome','Rome','Italy','rome','Domes, arches and warm stone',3),
  ('tokyo','Tokyo','Japan','tokyo','Dense neon skyline and lattice tower',4),
  ('shanghai','Shanghai','China','shanghai','Riverfront supertalls and pearl tower',5);

create table properties (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('PR-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10))),
  owner_id uuid not null default auth.uid() references users(id),
  destination_slug text not null references destinations(slug),
  title text not null check (length(trim(title)) between 3 and 160),
  description text not null default '' check (length(description) <= 5000),
  address text not null default '',
  property_type text not null default 'residential' check (property_type in ('residential','commercial','mixed','hospitality')),
  currency char(3) not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  total_valuation numeric(18,2) check (total_valuation > 0),
  legal_structure text not null default '' check (length(legal_structure) <= 3000),
  status property_status not null default 'draft',
  review_note text,
  reviewed_by uuid references users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on properties(owner_id);
create index on properties(status, destination_slug);

create table buildings (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  pos_x numeric not null default 0 check (pos_x between -60 and 60),
  pos_z numeric not null default 0 check (pos_z between -60 and 60),
  width numeric not null default 8 check (width between 3 and 30),
  depth numeric not null default 8 check (depth between 3 and 30),
  style text not null default 'glass' check (style in ('glass','stone','residential')),
  unique (id, property_id)
);
create index on buildings(property_id);

create table floors (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null,
  building_id uuid not null,
  level int not null check (level between 0 and 200),
  label text not null default '',
  foreign key (building_id, property_id) references buildings(id, property_id) on delete cascade,
  unique (building_id, level),
  unique (id, property_id)
);
create index on floors(property_id);

create table apartments (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null,
  floor_id uuid not null,
  unit_number text not null check (length(trim(unit_number)) between 1 and 20),
  area_sqm numeric(10,2) not null check (area_sqm > 0),
  bedrooms int not null default 1 check (bedrooms between 0 and 20),
  bathrooms int not null default 1 check (bathrooms between 0 and 20),
  price numeric(18,2) check (price > 0),
  availability availability not null default 'available',
  specifications text not null default '' check (length(specifications) <= 3000),
  foreign key (floor_id, property_id) references floors(id, property_id) on delete cascade,
  unique (floor_id, unit_number),
  unique (id, property_id)
);
create index on apartments(property_id);

create table rooms (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null,
  apartment_id uuid not null,
  name text not null,
  type room_type not null,
  x numeric not null check (x between -50 and 50),
  z numeric not null check (z between -50 and 50),
  width numeric not null check (width between 1 and 30),
  depth numeric not null check (depth between 1 and 30),
  foreign key (apartment_id, property_id) references apartments(id, property_id) on delete cascade
);
create index on rooms(apartment_id);
create index on rooms(property_id);

create table property_assets (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  apartment_id uuid,
  kind text not null check (kind in ('image','model_glb','panorama')),
  storage_path text not null unique,
  title text not null default '',
  licence text not null default '',
  created_at timestamptz not null default now(),
  foreign key (apartment_id, property_id) references apartments(id, property_id) on delete cascade,
  check (kind = 'image' or length(trim(licence)) > 0),
  check (split_part(storage_path,'/',1) = property_id::text)
);
create index on property_assets(property_id);

create table property_documents (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  doc_type text not null check (doc_type in ('title','ownership','legal_structure','valuation','permit','other')),
  storage_path text not null unique,
  title text not null check (length(trim(title)) > 0),
  uploaded_by uuid not null default auth.uid() references users(id),
  created_at timestamptz not null default now(),
  check (split_part(storage_path,'/',1) = property_id::text)
);
create index on property_documents(property_id);

create table investment_offers (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id),
  title text not null,
  total_units int not null check (total_units > 0),
  unit_price numeric(18,2) not null check (unit_price > 0),
  min_units int not null default 1 check (min_units > 0),
  currency char(3) not null,
  structure_description text not null default '',
  legal_reference text,
  legal_verified_by uuid references users(id),
  legal_verified_at timestamptz,
  status offer_status not null default 'draft',
  is_sandbox boolean not null default true check (is_sandbox),
  created_at timestamptz not null default now(),
  check (min_units <= total_units),
  check (status = 'draft' or (legal_verified_at is not null and legal_verified_by is not null
         and length(trim(coalesce(legal_reference,''))) > 0 and length(trim(structure_description)) > 0))
);
create index on investment_offers(property_id, status);

create table investment_applications (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references investment_offers(id),
  investor_id uuid not null references users(id),
  units int not null check (units > 0),
  amount numeric(18,2) not null check (amount > 0),
  currency char(3) not null,
  status application_status not null default 'pending',
  note text,
  reviewed_by uuid references users(id),
  reviewed_at timestamptz,
  is_sandbox boolean not null default true check (is_sandbox),
  created_at timestamptz not null default now()
);
create index on investment_applications(investor_id);
create index on investment_applications(offer_id, status);

create table token_allocations (
  id bigint generated always as identity primary key,
  offer_id uuid not null references investment_offers(id),
  investor_id uuid not null references users(id),
  application_id uuid not null references investment_applications(id),
  entry_type text not null check (entry_type in ('issue','cancel')),
  units int not null check ((entry_type='issue' and units > 0) or (entry_type='cancel' and units < 0)),
  recorded_by uuid not null references users(id),
  is_sandbox boolean not null default true check (is_sandbox),
  created_at timestamptz not null default now(),
  unique (application_id, entry_type)
);
create index on token_allocations(investor_id);
create index on token_allocations(offer_id);

create table ownership_records (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references investment_offers(id),
  investor_id uuid not null references users(id),
  units int not null check (units >= 0),
  is_legal_title boolean not null default false check (not is_legal_title),
  updated_at timestamptz not null default now(),
  unique (offer_id, investor_id)
);
create index on ownership_records(investor_id);

create table wallets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  balance numeric(18,2) not null default 0 check (balance >= 0),
  held numeric(18,2) not null default 0 check (held >= 0),
  is_sandbox boolean not null default true check (is_sandbox),
  unique (user_id, currency)
);

create table payment_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id),
  amount numeric(18,2) not null check (amount > 0 and amount <= 10000000),
  currency char(3) not null,
  reference text not null default '',
  status review_status not null default 'pending',
  review_note text,
  reviewed_by uuid references users(id),
  reviewed_at timestamptz,
  is_sandbox boolean not null default true check (is_sandbox),
  created_at timestamptz not null default now()
);
create index on payment_requests(user_id);
create index on payment_requests(status);

create table withdrawal_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id),
  amount numeric(18,2) not null check (amount > 0),
  currency char(3) not null,
  destination_note text not null check (length(trim(destination_note)) between 3 and 200),
  status review_status not null default 'pending',
  review_note text,
  reviewed_by uuid references users(id),
  reviewed_at timestamptz,
  is_sandbox boolean not null default true check (is_sandbox),
  created_at timestamptz not null default now()
);
create index on withdrawal_requests(user_id);
create index on withdrawal_requests(status);

create table wallet_transactions (
  id bigint generated always as identity primary key,
  wallet_id uuid not null references wallets(id),
  user_id uuid not null references users(id),
  type text not null check (type in ('deposit','withdrawal','investment','refund','rental_income')),
  amount numeric(18,2) not null check (amount <> 0),
  currency char(3) not null,
  reference_id uuid,
  is_sandbox boolean not null default true check (is_sandbox),
  created_at timestamptz not null default now()
);
create index on wallet_transactions(user_id, created_at desc);
create unique index on wallet_transactions(type, reference_id) where type <> 'rental_income';

create table rental_income_records (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references investment_offers(id),
  investor_id uuid not null references users(id),
  period text not null check (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  units int not null check (units > 0),
  amount numeric(18,2) not null check (amount > 0),
  currency char(3) not null,
  is_sandbox boolean not null default true check (is_sandbox),
  created_at timestamptz not null default now(),
  unique (offer_id, investor_id, period)
);
create index on rental_income_records(investor_id);

create table enquiries (
  id uuid primary key default gen_random_uuid(),
  property_id uuid references properties(id) on delete cascade,
  user_id uuid references users(id),
  name text not null check (length(trim(name)) between 2 and 120),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  message text not null check (length(trim(message)) between 5 and 2000),
  status text not null default 'new' check (status in ('new','contacted','qualified','won','lost')),
  notes text not null default '',
  created_at timestamptz not null default now()
);
create index on enquiries(property_id);
create index on enquiries(lower(email), created_at);

create table sales_offers (
  id uuid primary key default gen_random_uuid(),
  apartment_id uuid not null references apartments(id),
  property_id uuid not null references properties(id),
  buyer_id uuid not null references users(id),
  amount numeric(18,2) not null check (amount > 0),
  counter_amount numeric(18,2) check (counter_amount > 0),
  message text not null default '' check (length(message) <= 1000),
  status text not null default 'open' check (status in ('open','countered','accepted','rejected','withdrawn')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on sales_offers(property_id);
create index on sales_offers(buyer_id);

create table seller_commissions (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references users(id),
  sales_offer_id uuid not null unique references sales_offers(id),
  rate_percent numeric(5,2) not null check (rate_percent > 0 and rate_percent <= 20),
  amount numeric(18,2) not null check (amount > 0),
  currency char(3) not null,
  status text not null default 'pending' check (status in ('pending','approved','paid','cancelled')),
  created_at timestamptz not null default now()
);
create index on seller_commissions(seller_id);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  title text not null,
  body text not null default '',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on notifications(user_id, created_at desc);

create table support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references users(id),
  subject text not null check (length(trim(subject)) between 3 and 160),
  body text not null check (length(trim(body)) between 5 and 3000),
  status text not null default 'open' check (status in ('open','in_progress','resolved','closed')),
  created_at timestamptz not null default now()
);
create index on support_tickets(user_id);

create table support_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references support_tickets(id) on delete cascade,
  author_id uuid not null default auth.uid() references users(id),
  body text not null check (length(trim(body)) between 1 and 3000),
  created_at timestamptz not null default now()
);
create index on support_messages(ticket_id);

create table audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  table_name text not null,
  row_id text,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);
create index on audit_logs(created_at desc);
create index on audit_logs(table_name, row_id);

create table site_content (
  key text primary key check (key ~ '^[a-z0-9-]+$'),
  title text not null,
  body text not null,
  updated_at timestamptz not null default now()
);

create table system_settings (
  key text primary key,
  value text not null,
  is_public boolean not null default false,
  check (key <> 'payments_mode' or value = 'sandbox')
);
insert into system_settings values ('payments_mode','sandbox',true),('support_email','',true);
