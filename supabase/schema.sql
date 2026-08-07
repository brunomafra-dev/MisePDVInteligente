create extension if not exists "pgcrypto";

create type public.user_role as enum ('owner', 'manager', 'cashier', 'kitchen', 'stock');
create type public.sales_channel as enum ('counter', 'table', 'delivery');
create type public.order_status as enum ('pending_confirmation', 'new', 'preparing', 'ready', 'delivered', 'paid', 'cancelled');
create type public.payment_method as enum ('cash', 'pix', 'credit', 'debit', 'voucher', 'online');
create type public.fiscal_status as enum ('disabled', 'pending', 'authorized', 'rejected');
create type public.inventory_movement_type as enum ('receipt', 'sale', 'production', 'count_adjustment', 'waste', 'manual_exit');

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  logo_url text,
  plan_code text not null default 'essential' check (plan_code in ('essential', 'operation')),
  plan_price numeric(10,2) not null default 59.90,
  enabled_modules text[] not null default '{}',
  created_at timestamptz not null default now()
);

create table public.restaurant_units (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  city text not null,
  neighborhood text not null,
  cnpj text,
  fiscal_enabled boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.user_profiles (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid,
  unit_id uuid not null references public.restaurant_units(id) on delete cascade,
  name text not null,
  role public.user_role not null,
  created_at timestamptz not null default now()
);

create unique index user_profiles_auth_user_id_key
on public.user_profiles(auth_user_id)
where auth_user_id is not null;

create table public.dining_tables (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.restaurant_units(id) on delete cascade,
  label text not null,
  seats integer not null default 4,
  status text not null default 'free'
);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.restaurant_units(id) on delete cascade,
  name text not null,
  phone text not null,
  neighborhood text,
  created_at timestamptz not null default now()
);

create table public.ingredients (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.restaurant_units(id) on delete cascade,
  name text not null,
  measure text not null,
  average_cost numeric(10,4) not null default 0,
  minimum_stock numeric(12,3) not null default 0,
  active boolean not null default true
);

create table public.inventory_lots (
  id uuid primary key default gen_random_uuid(),
  ingredient_id uuid not null references public.ingredients(id) on delete cascade,
  supplier text not null,
  batch_code text not null,
  quantity numeric(12,3) not null,
  expires_at date not null,
  received_at date not null default current_date
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.restaurant_units(id) on delete cascade,
  name text not null,
  category text not null,
  price numeric(10,2) not null,
  active boolean not null default true,
  preparation_area text not null default 'kitchen'
);

create table public.recipe_items (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  ingredient_id uuid not null references public.ingredients(id) on delete restrict,
  quantity numeric(12,4) not null check (quantity > 0)
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.restaurant_units(id) on delete cascade,
  code text not null,
  channel public.sales_channel not null,
  status public.order_status not null default 'new',
  table_id uuid references public.dining_tables(id),
  customer_id uuid references public.customers(id),
  delivery_fee numeric(10,2) not null default 0,
  discount numeric(10,2) not null default 0,
  fiscal_status public.fiscal_status not null default 'disabled',
  whatsapp_status text not null default 'not_sent',
  opened_at timestamptz not null default now(),
  closed_at timestamptz
);

create table public.order_counters (
  unit_id uuid primary key references public.restaurant_units(id) on delete cascade,
  last_code bigint not null default 100 check (last_code >= 100)
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  quantity numeric(10,2) not null check (quantity > 0),
  custom_name text,
  unit_price numeric(10,2),
  notes text
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  method public.payment_method not null,
  amount numeric(10,2) not null check (amount > 0),
  external_id text,
  received_at timestamptz not null default now()
);

create table public.delivery_order_details (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete cascade,
  fulfillment text not null default 'delivery' check (fulfillment in ('delivery', 'pickup')),
  phone text not null,
  cpf text,
  neighborhood text,
  street text,
  number text,
  complement text,
  reference text,
  payment_method public.payment_method not null default 'pix',
  change_for numeric(10,2),
  whatsapp_opt_in boolean not null default true,
  eta_min integer not null default 35,
  eta_max integer not null default 55,
  source text not null default 'delivery_site',
  created_at timestamptz not null default now()
);

create table public.delivery_catalog_availability (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.restaurant_units(id) on delete cascade,
  item_id text not null,
  available boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (unit_id, item_id)
);

create table public.cash_sessions (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.restaurant_units(id) on delete cascade,
  opened_by uuid references public.user_profiles(id),
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  opening_amount numeric(10,2) not null default 0,
  expected_amount numeric(10,2) not null default 0,
  status text not null default 'open'
);

create unique index cash_sessions_one_open_per_unit
  on public.cash_sessions(unit_id)
  where status = 'open';

create table public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.restaurant_units(id) on delete cascade,
  ingredient_id uuid not null references public.ingredients(id) on delete restrict,
  order_id uuid references public.orders(id) on delete set null,
  type public.inventory_movement_type not null,
  quantity numeric(12,4) not null,
  cost_impact numeric(10,2) not null default 0,
  reason text not null,
  created_at timestamptz not null default now()
);

create table public.fiscal_documents (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  provider text not null default 'focus-nfe',
  status public.fiscal_status not null,
  reference text not null,
  access_key text,
  pdf_url text,
  xml_url text,
  rejection_reason text,
  created_at timestamptz not null default now()
);

create table public.whatsapp_templates (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.restaurant_units(id) on delete cascade,
  name text not null,
  category text not null,
  status text not null default 'draft',
  monthly_price numeric(10,2)
);

create table public.security_rate_limits (
  key text primary key,
  count integer not null default 0,
  reset_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.organizations enable row level security;
alter table public.restaurant_units enable row level security;
alter table public.user_profiles enable row level security;
alter table public.dining_tables enable row level security;
alter table public.customers enable row level security;
alter table public.ingredients enable row level security;
alter table public.inventory_lots enable row level security;
alter table public.products enable row level security;
alter table public.recipe_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_counters enable row level security;
alter table public.order_items enable row level security;
alter table public.delivery_order_details enable row level security;
alter table public.delivery_catalog_availability enable row level security;
alter table public.payments enable row level security;
alter table public.cash_sessions enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.fiscal_documents enable row level security;
alter table public.whatsapp_templates enable row level security;
alter table public.security_rate_limits enable row level security;

create index idx_orders_unit_status on public.orders(unit_id, status);
create unique index orders_unit_code_key on public.orders(unit_id, code);
create unique index orders_one_active_per_table
  on public.orders(table_id)
  where table_id is not null and status not in ('paid', 'cancelled');
create index idx_delivery_order_details_order on public.delivery_order_details(order_id);
create index idx_delivery_catalog_availability_unit on public.delivery_catalog_availability(unit_id);
create index idx_inventory_lots_expiry on public.inventory_lots(ingredient_id, expires_at);
create index idx_movements_unit_created on public.inventory_movements(unit_id, created_at desc);
create index idx_security_rate_limits_reset on public.security_rate_limits(reset_at);

create or replace function public.take_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
)
returns table(allowed boolean, current_count integer, reset_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_reset_at timestamptz := now() + make_interval(secs => p_window_seconds);
  v_record public.security_rate_limits%rowtype;
begin
  insert into public.security_rate_limits as limits (key, count, reset_at, updated_at)
  values (p_key, 1, v_reset_at, v_now)
  on conflict (key) do update
    set count = case
      when limits.reset_at <= v_now then 1
      else limits.count + 1
    end,
    reset_at = case
      when limits.reset_at <= v_now then v_reset_at
      else limits.reset_at
    end,
    updated_at = v_now
  returning limits.* into v_record;

  return query
  select
    v_record.count <= p_limit,
    v_record.count,
    v_record.reset_at;
end;
$$;

revoke all on function public.take_rate_limit(text, integer, integer) from public;
grant execute on function public.take_rate_limit(text, integer, integer) to service_role;

create or replace function public.next_order_code(p_unit_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_next bigint;
begin
  insert into public.order_counters (unit_id, last_code)
  values (p_unit_id, 101)
  on conflict (unit_id) do update
    set last_code = order_counters.last_code + 1
  returning order_counters.last_code into v_next;

  if v_next is null then
    raise exception 'Nao foi possivel alocar o codigo do pedido';
  end if;

  return v_next::text;
end;
$$;

revoke all on function public.next_order_code(uuid) from public, anon, authenticated;
grant execute on function public.next_order_code(uuid) to service_role;

create or replace function public.sync_order_counter()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.code ~ '^[0-9]{1,18}$' then
    insert into public.order_counters (unit_id, last_code)
    values (new.unit_id, greatest(new.code::bigint, 100))
    on conflict (unit_id) do update
      set last_code = greatest(order_counters.last_code, excluded.last_code);
  end if;

  return new;
end;
$$;

revoke all on function public.sync_order_counter() from public, anon, authenticated;

create trigger orders_sync_counter
after insert or update of code, unit_id on public.orders
for each row execute function public.sync_order_counter();
