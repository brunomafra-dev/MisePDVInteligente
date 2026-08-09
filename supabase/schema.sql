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
alter table public.payments
  add column if not exists cash_session_id uuid references public.cash_sessions(id) on delete restrict;

alter table public.orders
  add column if not exists payment_status text not null default 'unpaid'
  check (payment_status in ('unpaid', 'partial', 'paid', 'refunded'));

update public.orders orders
set payment_status = case
  when orders.status = 'paid' then 'paid'
  when exists (select 1 from public.payments payment where payment.order_id = orders.id)
    then 'partial'
  else 'unpaid'
end;

create index if not exists idx_orders_unit_payment_status
  on public.orders(unit_id, payment_status);

create index if not exists idx_payments_cash_session
  on public.payments(cash_session_id, received_at);

create table if not exists public.audit_events (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.restaurant_units(id) on delete cascade,
  actor_profile_id uuid references public.user_profiles(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.audit_events enable row level security;

create index if not exists idx_audit_events_unit_created
  on public.audit_events(unit_id, created_at desc);

create or replace function public.consume_sale_stock_locked(
  p_unit_id uuid,
  p_order_id uuid,
  p_movements jsonb
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_movement record;
  v_lot record;
  v_remaining numeric(12,4);
  v_consumed numeric(12,4);
begin
  if p_movements is null or jsonb_typeof(p_movements) <> 'array' then
    raise exception 'Movimentos de estoque invalidos';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_movements) as movement(
      id uuid,
      unit_id uuid,
      ingredient_id uuid,
      order_id uuid,
      type text,
      quantity numeric,
      cost_impact numeric,
      reason text,
      created_at timestamptz
    )
    left join public.ingredients ingredient
      on ingredient.id = movement.ingredient_id
      and ingredient.unit_id = p_unit_id
    where movement.unit_id is distinct from p_unit_id
      or movement.order_id is distinct from p_order_id
      or movement.type is distinct from 'sale'
      or movement.quantity >= 0
      or movement.quantity is null
      or movement.cost_impact < 0
      or movement.cost_impact is null
      or movement.reason is null
      or ingredient.id is null
  ) then
    raise exception 'Movimento de estoque nao pertence ao pedido e unidade informados';
  end if;

  for v_movement in
    select *
    from jsonb_to_recordset(p_movements) as movement(
      id uuid,
      unit_id uuid,
      ingredient_id uuid,
      order_id uuid,
      type text,
      quantity numeric,
      cost_impact numeric,
      reason text,
      created_at timestamptz
    )
  loop
    v_remaining := abs(v_movement.quantity);

    for v_lot in
      select lot.id, lot.quantity
      from public.inventory_lots lot
      where lot.ingredient_id = v_movement.ingredient_id
        and lot.quantity > 0
        and lot.expires_at >= current_date
      order by lot.expires_at, lot.received_at, lot.id
      for update
    loop
      exit when v_remaining <= 0.0001;
      v_consumed := least(v_lot.quantity, v_remaining);

      update public.inventory_lots
      set quantity = quantity - v_consumed
      where id = v_lot.id;

      v_remaining := v_remaining - v_consumed;
    end loop;

    if v_remaining > 0.0001 then
      raise exception 'Estoque insuficiente para concluir a operacao';
    end if;

    insert into public.inventory_movements (
      id,
      unit_id,
      ingredient_id,
      order_id,
      type,
      quantity,
      cost_impact,
      reason,
      created_at
    ) values (
      v_movement.id,
      p_unit_id,
      v_movement.ingredient_id,
      p_order_id,
      'sale'::public.inventory_movement_type,
      v_movement.quantity,
      v_movement.cost_impact,
      v_movement.reason,
      coalesce(v_movement.created_at, now())
    );
  end loop;
end;
$$;

revoke all on function public.consume_sale_stock_locked(uuid, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.consume_sale_stock_locked(uuid, uuid, jsonb)
  to service_role;

create or replace function public.create_order_atomic(
  p_unit_id uuid,
  p_actor_profile_id uuid,
  p_order jsonb,
  p_items jsonb,
  p_movements jsonb
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_order_id uuid := (p_order->>'id')::uuid;
  v_channel text := p_order->>'channel';
  v_table_id uuid := nullif(p_order->>'table_id', '')::uuid;
  v_customer_id uuid := nullif(p_order->>'customer_id', '')::uuid;
  v_delivery_fee numeric(10,2) := coalesce((p_order->>'delivery_fee')::numeric, 0);
  v_discount numeric(10,2) := coalesce((p_order->>'discount')::numeric, 0);
  v_subtotal numeric(12,2);
begin
  if (p_order->>'unit_id')::uuid is distinct from p_unit_id then
    raise exception 'Pedido fora da unidade informada';
  end if;

  if v_channel not in ('counter', 'table', 'delivery') then
    raise exception 'Canal de venda invalido';
  end if;

  if v_channel <> 'delivery' then
    perform 1
    from public.cash_sessions cash_session
    where cash_session.unit_id = p_unit_id
      and cash_session.status = 'open'
    for update;

    if not found then
      raise exception 'Abra o caixa antes de vender ou receber';
    end if;
  end if;

  if v_channel = 'table' then
    if v_table_id is null then
      raise exception 'Pedido de mesa exige uma mesa';
    end if;

    perform 1
    from public.dining_tables dining_table
    where dining_table.id = v_table_id
      and dining_table.unit_id = p_unit_id
      and dining_table.status = 'free'
    for update;

    if not found then
      raise exception 'Mesa indisponivel para abertura da comanda';
    end if;
  elsif v_table_id is not null then
    raise exception 'Somente pedido de mesa pode informar mesa';
  end if;

  if v_channel <> 'delivery' and v_delivery_fee <> 0 then
    raise exception 'Taxa de entrega so pode ser usada no delivery';
  end if;

  if v_customer_id is not null and not exists (
    select 1 from public.customers customer
    where customer.id = v_customer_id and customer.unit_id = p_unit_id
  ) then
    raise exception 'Cliente nao pertence a unidade';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Pedido precisa ter ao menos um item';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_items) as item(
      id uuid,
      order_id uuid,
      product_id uuid,
      quantity numeric,
      custom_name text,
      unit_price numeric,
      notes text
    )
    left join public.products product
      on product.id = item.product_id and product.unit_id = p_unit_id
    where item.order_id is distinct from v_order_id
      or item.quantity <= 0
      or item.quantity is null
      or item.unit_price < 0
      or item.unit_price is null
      or product.id is null
  ) then
    raise exception 'Item nao pertence ao pedido ou a unidade informada';
  end if;

  select coalesce(sum(item.quantity * item.unit_price), 0)
  into v_subtotal
  from jsonb_to_recordset(p_items) as item(quantity numeric, unit_price numeric);

  if v_discount < 0 or v_discount > v_subtotal + 0.009 then
    raise exception 'Desconto nao pode ultrapassar o subtotal do pedido';
  end if;

  insert into public.orders (
    id,
    unit_id,
    code,
    channel,
    status,
    table_id,
    customer_id,
    delivery_fee,
    discount,
    fiscal_status,
    whatsapp_status,
    opened_at
  ) values (
    v_order_id,
    p_unit_id,
    p_order->>'code',
    v_channel::public.sales_channel,
    'new'::public.order_status,
    v_table_id,
    v_customer_id,
    case when v_channel = 'delivery' then v_delivery_fee else 0 end,
    v_discount,
    (p_order->>'fiscal_status')::public.fiscal_status,
    'not_sent',
    coalesce((p_order->>'opened_at')::timestamptz, now())
  );

  insert into public.order_items (
    id,
    order_id,
    product_id,
    quantity,
    custom_name,
    unit_price,
    notes
  )
  select
    item.id,
    v_order_id,
    item.product_id,
    item.quantity,
    item.custom_name,
    item.unit_price,
    item.notes
  from jsonb_to_recordset(p_items) as item(
    id uuid,
    order_id uuid,
    product_id uuid,
    quantity numeric,
    custom_name text,
    unit_price numeric,
    notes text
  );

  perform public.consume_sale_stock_locked(
    p_unit_id,
    v_order_id,
    coalesce(p_movements, '[]'::jsonb)
  );

  if v_table_id is not null then
    update public.dining_tables
    set status = 'open'
    where id = v_table_id and unit_id = p_unit_id;
  end if;

  insert into public.audit_events (
    unit_id,
    actor_profile_id,
    action,
    entity_type,
    entity_id,
    metadata
  ) values (
    p_unit_id,
    p_actor_profile_id,
    'order.created',
    'order',
    v_order_id,
    jsonb_build_object('channel', v_channel, 'code', p_order->>'code')
  );
end;
$$;

revoke all on function public.create_order_atomic(uuid, uuid, jsonb, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.create_order_atomic(uuid, uuid, jsonb, jsonb, jsonb)
  to service_role;

create or replace function public.append_order_items_atomic(
  p_unit_id uuid,
  p_actor_profile_id uuid,
  p_order_id uuid,
  p_items jsonb,
  p_movements jsonb
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_order record;
begin
  select orders.id, orders.channel, orders.status, orders.payment_status
  into v_order
  from public.orders orders
  where orders.id = p_order_id and orders.unit_id = p_unit_id
  for update;

  if not found then
    raise exception 'Pedido nao pertence a unidade';
  end if;

  if v_order.status not in ('new', 'preparing') then
    raise exception 'Pedido encerrado nao aceita novos itens';
  end if;

  if v_order.payment_status = 'paid' then
    raise exception 'Pedido quitado nao aceita novos itens';
  end if;

  if v_order.channel <> 'delivery' then
    perform 1
    from public.cash_sessions cash_session
    where cash_session.unit_id = p_unit_id and cash_session.status = 'open'
    for update;

    if not found then
      raise exception 'Abra o caixa antes de vender ou receber';
    end if;
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Informe ao menos um item';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_items) as item(
      id uuid,
      order_id uuid,
      product_id uuid,
      quantity numeric,
      custom_name text,
      unit_price numeric,
      notes text
    )
    left join public.products product
      on product.id = item.product_id and product.unit_id = p_unit_id
    where item.order_id is distinct from p_order_id
      or item.quantity <= 0
      or item.quantity is null
      or item.unit_price < 0
      or item.unit_price is null
      or product.id is null
  ) then
    raise exception 'Item nao pertence ao pedido ou a unidade informada';
  end if;

  insert into public.order_items (
    id,
    order_id,
    product_id,
    quantity,
    custom_name,
    unit_price,
    notes
  )
  select
    item.id,
    p_order_id,
    item.product_id,
    item.quantity,
    item.custom_name,
    item.unit_price,
    item.notes
  from jsonb_to_recordset(p_items) as item(
    id uuid,
    order_id uuid,
    product_id uuid,
    quantity numeric,
    custom_name text,
    unit_price numeric,
    notes text
  );

  perform public.consume_sale_stock_locked(
    p_unit_id,
    p_order_id,
    coalesce(p_movements, '[]'::jsonb)
  );

  insert into public.audit_events (
    unit_id,
    actor_profile_id,
    action,
    entity_type,
    entity_id,
    metadata
  ) values (
    p_unit_id,
    p_actor_profile_id,
    'order.items_appended',
    'order',
    p_order_id,
    jsonb_build_object('item_count', jsonb_array_length(p_items))
  );
end;
$$;

revoke all on function public.append_order_items_atomic(uuid, uuid, uuid, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.append_order_items_atomic(uuid, uuid, uuid, jsonb, jsonb)
  to service_role;

create or replace function public.settle_order_atomic(
  p_unit_id uuid,
  p_actor_profile_id uuid,
  p_order_id uuid,
  p_payment jsonb,
  p_table_id uuid default null
)
returns timestamptz
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_order record;
  v_session_id uuid;
  v_payment_id uuid := (p_payment->>'id')::uuid;
  v_method text := p_payment->>'method';
  v_amount numeric(10,2) := (p_payment->>'amount')::numeric;
  v_received_at timestamptz := now();
  v_existing record;
  v_total numeric(12,2);
  v_paid numeric(12,2);
  v_due numeric(12,2);
begin
  select orders.id, orders.channel, orders.status, orders.table_id,
         orders.delivery_fee, orders.discount
  into v_order
  from public.orders orders
  where orders.id = p_order_id and orders.unit_id = p_unit_id
  for update;

  if not found then
    raise exception 'Pedido nao pertence a unidade';
  end if;

  select payment.id, payment.order_id, payment.method, payment.amount, payment.received_at
  into v_existing
  from public.payments payment
  where payment.id = v_payment_id;

  if found then
    if v_existing.order_id is distinct from p_order_id
      or v_existing.method::text is distinct from v_method
      or abs(v_existing.amount - v_amount) > 0.009 then
      raise exception 'Identificador de pagamento ja utilizado';
    end if;

    return v_existing.received_at;
  end if;

  if v_order.status in ('paid', 'cancelled') then
    raise exception 'Pedido encerrado nao pode receber pagamento';
  end if;

  if v_order.channel = 'delivery' and v_order.status <> 'delivered' then
    raise exception 'Recebimento manual do delivery so pode ocorrer depois da entrega';
  end if;

  if v_order.table_id is distinct from p_table_id then
    raise exception 'Mesa informada nao corresponde ao pedido';
  end if;

  select cash_session.id
  into v_session_id
  from public.cash_sessions cash_session
  where cash_session.unit_id = p_unit_id and cash_session.status = 'open'
  for update;

  if not found then
    raise exception 'Abra o caixa antes de vender ou receber';
  end if;

  perform 1 from public.payments payment where payment.order_id = p_order_id for update;

  select coalesce(sum(item.quantity * coalesce(item.unit_price, product.price)), 0)
  into v_total
  from public.order_items item
  join public.products product on product.id = item.product_id
  where item.order_id = p_order_id;

  v_total := greatest(0, v_total + v_order.delivery_fee - v_order.discount);

  select coalesce(sum(payment.amount), 0)
  into v_paid
  from public.payments payment
  where payment.order_id = p_order_id;

  v_due := greatest(0, v_total - v_paid);

  if v_due <= 0.009 then
    raise exception 'Pedido nao possui saldo pendente';
  end if;

  if v_amount <= 0 or abs(v_due - v_amount) > 0.009 then
    raise exception 'Pagamento deve quitar exatamente o saldo do pedido';
  end if;

  insert into public.payments (
    id,
    order_id,
    cash_session_id,
    method,
    amount,
    external_id,
    received_at
  ) values (
    v_payment_id,
    p_order_id,
    v_session_id,
    v_method::public.payment_method,
    v_amount,
    null,
    v_received_at
  );

  update public.orders
  set payment_status = 'paid',
      status = case
        when v_order.status in ('ready', 'delivered') then 'paid'::public.order_status
        else v_order.status
      end,
      closed_at = case
        when v_order.status in ('ready', 'delivered') then v_received_at
        else null
      end
  where id = p_order_id and unit_id = p_unit_id;

  if v_order.table_id is not null and v_order.status in ('ready', 'delivered') then
    update public.dining_tables
    set status = 'free'
    where id = v_order.table_id and unit_id = p_unit_id;
  end if;

  insert into public.audit_events (
    unit_id,
    actor_profile_id,
    action,
    entity_type,
    entity_id,
    metadata
  ) values (
    p_unit_id,
    p_actor_profile_id,
    'order.settled',
    'order',
    p_order_id,
    jsonb_build_object('payment_id', v_payment_id, 'method', v_method, 'amount', v_amount)
  );

  return v_received_at;
end;
$$;

revoke all on function public.settle_order_atomic(uuid, uuid, uuid, jsonb, uuid)
  from public, anon, authenticated;
grant execute on function public.settle_order_atomic(uuid, uuid, uuid, jsonb, uuid)
  to service_role;

create or replace function public.complete_order_atomic(
  p_unit_id uuid,
  p_actor_profile_id uuid,
  p_order_id uuid
)
returns timestamptz
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_order record;
  v_total numeric(12,2);
  v_paid numeric(12,2);
  v_closed_at timestamptz := now();
begin
  select orders.id, orders.status, orders.payment_status, orders.table_id,
         orders.delivery_fee, orders.discount
  into v_order
  from public.orders orders
  where orders.id = p_order_id and orders.unit_id = p_unit_id
  for update;

  if not found then
    raise exception 'Pedido nao pertence a unidade';
  end if;

  if v_order.status in ('paid', 'cancelled') then
    raise exception 'Pedido ja esta encerrado';
  end if;

  if v_order.payment_status <> 'paid' then
    perform 1
    from public.cash_sessions cash_session
    where cash_session.unit_id = p_unit_id and cash_session.status = 'open'
    for update;

    if not found then
      raise exception 'Abra o caixa antes de encerrar o pedido';
    end if;
  end if;

  perform 1 from public.payments payment where payment.order_id = p_order_id for update;

  select coalesce(sum(item.quantity * coalesce(item.unit_price, product.price)), 0)
  into v_total
  from public.order_items item
  join public.products product on product.id = item.product_id
  where item.order_id = p_order_id;

  v_total := greatest(0, v_total + v_order.delivery_fee - v_order.discount);

  select coalesce(sum(payment.amount), 0)
  into v_paid
  from public.payments payment
  where payment.order_id = p_order_id;

  if greatest(0, v_total - v_paid) > 0.009 then
    raise exception 'Pedido ainda possui saldo pendente';
  end if;

  update public.orders
  set payment_status = 'paid', status = 'paid', closed_at = v_closed_at
  where id = p_order_id and unit_id = p_unit_id;

  if v_order.table_id is not null then
    update public.dining_tables
    set status = 'free'
    where id = v_order.table_id and unit_id = p_unit_id;
  end if;

  insert into public.audit_events (
    unit_id,
    actor_profile_id,
    action,
    entity_type,
    entity_id,
    metadata
  ) values (
    p_unit_id,
    p_actor_profile_id,
    'order.completed_without_payment',
    'order',
    p_order_id,
    jsonb_build_object('total', v_total, 'paid', v_paid)
  );

  return v_closed_at;
end;
$$;

revoke all on function public.complete_order_atomic(uuid, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.complete_order_atomic(uuid, uuid, uuid)
  to service_role;

create or replace function public.open_cash_atomic(
  p_unit_id uuid,
  p_actor_profile_id uuid,
  p_cash_session_id uuid,
  p_opening_amount numeric
)
returns timestamptz
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_opened_at timestamptz := now();
begin
  if p_opening_amount < 0 then
    raise exception 'Fundo inicial nao pode ser negativo';
  end if;

  insert into public.cash_sessions (
    id,
    unit_id,
    opened_by,
    opened_at,
    opening_amount,
    expected_amount,
    status
  ) values (
    p_cash_session_id,
    p_unit_id,
    p_actor_profile_id,
    v_opened_at,
    p_opening_amount,
    p_opening_amount,
    'open'
  );

  insert into public.audit_events (
    unit_id,
    actor_profile_id,
    action,
    entity_type,
    entity_id,
    metadata
  ) values (
    p_unit_id,
    p_actor_profile_id,
    'cash.opened',
    'cash_session',
    p_cash_session_id,
    jsonb_build_object('opening_amount', p_opening_amount)
  );

  return v_opened_at;
end;
$$;

revoke all on function public.open_cash_atomic(uuid, uuid, uuid, numeric)
  from public, anon, authenticated;
grant execute on function public.open_cash_atomic(uuid, uuid, uuid, numeric)
  to service_role;

create or replace function public.close_cash_atomic(
  p_unit_id uuid,
  p_actor_profile_id uuid,
  p_cash_session_id uuid
)
returns numeric
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_session record;
  v_expected numeric(12,2);
begin
  select cash_session.id, cash_session.opening_amount, cash_session.status
  into v_session
  from public.cash_sessions cash_session
  where cash_session.id = p_cash_session_id and cash_session.unit_id = p_unit_id
  for update;

  if not found then
    raise exception 'Caixa nao pertence a unidade';
  end if;

  if v_session.status <> 'open' then
    raise exception 'Caixa ja esta fechado';
  end if;

  select v_session.opening_amount + coalesce(sum(payment.amount), 0)
  into v_expected
  from public.payments payment
  where payment.cash_session_id = p_cash_session_id
    and payment.method = 'cash';

  update public.cash_sessions
  set status = 'closed', expected_amount = v_expected, closed_at = now()
  where id = p_cash_session_id and unit_id = p_unit_id;

  insert into public.audit_events (
    unit_id,
    actor_profile_id,
    action,
    entity_type,
    entity_id,
    metadata
  ) values (
    p_unit_id,
    p_actor_profile_id,
    'cash.closed',
    'cash_session',
    p_cash_session_id,
    jsonb_build_object('expected_amount', v_expected)
  );

  return v_expected;
end;
$$;

revoke all on function public.close_cash_atomic(uuid, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.close_cash_atomic(uuid, uuid, uuid)
  to service_role;

-- Vincula pagamentos antigos ao turno que estava aberto quando foram recebidos.
update public.payments payment
set cash_session_id = (
  select cash_session.id
  from public.cash_sessions cash_session
  join public.orders orders on orders.id = payment.order_id
  where cash_session.unit_id = orders.unit_id
    and payment.received_at >= cash_session.opened_at
    and payment.received_at <= coalesce(cash_session.closed_at, now())
  order by cash_session.opened_at desc
  limit 1
)
where payment.cash_session_id is null;
create or replace function public.create_delivery_order_atomic(
  p_unit_id uuid,
  p_order jsonb,
  p_customer jsonb,
  p_items jsonb,
  p_detail jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_order_id uuid := (p_order->>'id')::uuid;
  v_customer_id uuid;
  v_technical_product_id uuid;
  v_code text;
  v_opened_at timestamptz := now();
  v_phone text := p_customer->>'phone';
  v_fulfillment text := p_detail->>'fulfillment';
  v_delivery_fee numeric(10,2) := coalesce((p_order->>'delivery_fee')::numeric, 0);
begin
  if not exists (
    select 1 from public.restaurant_units unit where unit.id = p_unit_id
  ) then
    raise exception 'Unidade do delivery indisponivel';
  end if;

  if v_phone is null or length(v_phone) < 8 or (p_detail->>'phone') is distinct from v_phone then
    raise exception 'Telefone do cliente invalido';
  end if;

  if v_fulfillment not in ('delivery', 'pickup') then
    raise exception 'Modalidade de entrega invalida';
  end if;

  if v_fulfillment = 'delivery'
    and (nullif(p_detail->>'street', '') is null or nullif(p_detail->>'number', '') is null) then
    raise exception 'Endereco obrigatorio para entrega';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Pedido precisa ter ao menos um item';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_items) as item(
      id uuid,
      quantity numeric,
      custom_name text,
      unit_price numeric,
      notes text
    )
    where item.id is null
      or item.quantity <= 0
      or item.quantity is null
      or item.unit_price < 0
      or item.unit_price is null
      or nullif(item.custom_name, '') is null
  ) then
    raise exception 'Item do delivery invalido';
  end if;

  -- Serializa o cadastro natural por unidade/telefone sem depender de uma busca seguida de insert.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_unit_id::text || ':customer:' || v_phone, 0)
  );

  select customer.id
  into v_customer_id
  from public.customers customer
  where customer.unit_id = p_unit_id and customer.phone = v_phone
  order by customer.created_at
  limit 1
  for update;

  if not found then
    v_customer_id := coalesce(nullif(p_customer->>'id', '')::uuid, gen_random_uuid());

    insert into public.customers (id, unit_id, name, phone, neighborhood)
    values (
      v_customer_id,
      p_unit_id,
      p_customer->>'name',
      v_phone,
      nullif(p_customer->>'neighborhood', '')
    );
  else
    update public.customers
    set name = p_customer->>'name',
        neighborhood = nullif(p_customer->>'neighborhood', '')
    where id = v_customer_id and unit_id = p_unit_id;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_unit_id::text || ':technical-delivery-product', 0)
  );

  select product.id
  into v_technical_product_id
  from public.products product
  where product.unit_id = p_unit_id and product.name = 'Item delivery proprio'
  order by product.id
  limit 1
  for update;

  if not found then
    v_technical_product_id := gen_random_uuid();

    insert into public.products (
      id,
      unit_id,
      name,
      category,
      price,
      active,
      preparation_area
    ) values (
      v_technical_product_id,
      p_unit_id,
      'Item delivery proprio',
      'Sistema',
      0,
      false,
      'kitchen'
    );
  else
    update public.products
    set active = false, category = 'Sistema', preparation_area = 'kitchen'
    where id = v_technical_product_id and unit_id = p_unit_id;
  end if;

  v_code := public.next_order_code(p_unit_id);

  insert into public.orders (
    id,
    unit_id,
    code,
    channel,
    status,
    table_id,
    customer_id,
    delivery_fee,
    discount,
    fiscal_status,
    whatsapp_status,
    opened_at
  ) values (
    v_order_id,
    p_unit_id,
    v_code,
    'delivery',
    'pending_confirmation',
    null,
    v_customer_id,
    v_delivery_fee,
    0,
    'disabled',
    case when coalesce((p_order->>'whatsapp_opt_in')::boolean, false) then 'queued' else 'not_sent' end,
    v_opened_at
  );

  insert into public.order_items (
    id,
    order_id,
    product_id,
    quantity,
    custom_name,
    unit_price,
    notes
  )
  select
    item.id,
    v_order_id,
    v_technical_product_id,
    item.quantity,
    item.custom_name,
    item.unit_price,
    item.notes
  from jsonb_to_recordset(p_items) as item(
    id uuid,
    quantity numeric,
    custom_name text,
    unit_price numeric,
    notes text
  );

  insert into public.delivery_order_details (
    id,
    order_id,
    fulfillment,
    phone,
    cpf,
    neighborhood,
    street,
    number,
    complement,
    reference,
    payment_method,
    change_for,
    whatsapp_opt_in,
    eta_min,
    eta_max,
    source
  ) values (
    (p_detail->>'id')::uuid,
    v_order_id,
    v_fulfillment,
    v_phone,
    nullif(p_detail->>'cpf', ''),
    nullif(p_detail->>'neighborhood', ''),
    case when v_fulfillment = 'delivery' then nullif(p_detail->>'street', '') else null end,
    case when v_fulfillment = 'delivery' then nullif(p_detail->>'number', '') else null end,
    case when v_fulfillment = 'delivery' then nullif(p_detail->>'complement', '') else null end,
    case when v_fulfillment = 'delivery' then nullif(p_detail->>'reference', '') else null end,
    (p_detail->>'payment_method')::public.payment_method,
    case
      when p_detail->>'payment_method' = 'cash'
        then nullif(p_detail->>'change_for', '')::numeric
      else null
    end,
    coalesce((p_detail->>'whatsapp_opt_in')::boolean, false),
    (p_detail->>'eta_min')::integer,
    (p_detail->>'eta_max')::integer,
    'delivery_site'
  );

  insert into public.audit_events (
    unit_id,
    actor_profile_id,
    action,
    entity_type,
    entity_id,
    metadata
  ) values (
    p_unit_id,
    null,
    'delivery_order.created',
    'order',
    v_order_id,
    jsonb_build_object('code', v_code, 'fulfillment', v_fulfillment)
  );

  return jsonb_build_object(
    'id', v_order_id,
    'code', v_code,
    'openedAt', v_opened_at,
    'customerId', v_customer_id
  );
end;
$$;

revoke all on function public.create_delivery_order_atomic(uuid, jsonb, jsonb, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.create_delivery_order_atomic(uuid, jsonb, jsonb, jsonb, jsonb)
  to service_role;

create or replace function public.adjust_stock_atomic(
  p_unit_id uuid,
  p_actor_profile_id uuid,
  p_movement jsonb,
  p_lot jsonb default null
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_movement_id uuid := (p_movement->>'id')::uuid;
  v_ingredient_id uuid := (p_movement->>'ingredient_id')::uuid;
  v_quantity numeric(12,4) := (p_movement->>'quantity')::numeric;
  v_type text := p_movement->>'type';
  v_lot record;
  v_remaining numeric(12,4);
  v_consumed numeric(12,4);
begin
  perform 1
  from public.ingredients ingredient
  where ingredient.id = v_ingredient_id and ingredient.unit_id = p_unit_id
  for update;

  if not found then
    raise exception 'Insumo nao pertence a unidade';
  end if;

  if (p_movement->>'unit_id')::uuid is distinct from p_unit_id
    or nullif(p_movement->>'order_id', '') is not null
    or v_quantity = 0
    or (v_quantity > 0 and v_type <> 'receipt')
    or (v_quantity < 0 and v_type <> 'manual_exit') then
    raise exception 'Movimento manual de estoque invalido';
  end if;

  if v_quantity > 0 then
    if p_lot is null
      or (p_lot->>'ingredient_id')::uuid is distinct from v_ingredient_id
      or abs((p_lot->>'quantity')::numeric - v_quantity) > 0.0001 then
      raise exception 'Entrada de estoque exige um lote correspondente';
    end if;

    insert into public.inventory_lots (
      id,
      ingredient_id,
      supplier,
      batch_code,
      quantity,
      expires_at,
      received_at
    ) values (
      (p_lot->>'id')::uuid,
      v_ingredient_id,
      p_lot->>'supplier',
      p_lot->>'batch_code',
      v_quantity,
      (p_lot->>'expires_at')::date,
      coalesce((p_lot->>'received_at')::date, current_date)
    );
  else
    if p_lot is not null then
      raise exception 'Saida manual nao pode criar lote';
    end if;

    v_remaining := abs(v_quantity);

    for v_lot in
      select lot.id, lot.quantity
      from public.inventory_lots lot
      where lot.ingredient_id = v_ingredient_id
        and lot.quantity > 0
        and lot.expires_at >= current_date
      order by lot.expires_at, lot.received_at, lot.id
      for update
    loop
      exit when v_remaining <= 0.0001;
      v_consumed := least(v_lot.quantity, v_remaining);

      update public.inventory_lots
      set quantity = quantity - v_consumed
      where id = v_lot.id;

      v_remaining := v_remaining - v_consumed;
    end loop;

    if v_remaining > 0.0001 then
      raise exception 'Estoque insuficiente para concluir a operacao';
    end if;
  end if;

  insert into public.inventory_movements (
    id,
    unit_id,
    ingredient_id,
    order_id,
    type,
    quantity,
    cost_impact,
    reason,
    created_at
  ) values (
    v_movement_id,
    p_unit_id,
    v_ingredient_id,
    null,
    v_type::public.inventory_movement_type,
    v_quantity,
    (p_movement->>'cost_impact')::numeric,
    p_movement->>'reason',
    coalesce((p_movement->>'created_at')::timestamptz, now())
  );

  insert into public.audit_events (
    unit_id,
    actor_profile_id,
    action,
    entity_type,
    entity_id,
    metadata
  ) values (
    p_unit_id,
    p_actor_profile_id,
    'stock.adjusted',
    'inventory_movement',
    v_movement_id,
    jsonb_build_object('ingredient_id', v_ingredient_id, 'quantity', v_quantity, 'type', v_type)
  );
end;
$$;

revoke all on function public.adjust_stock_atomic(uuid, uuid, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.adjust_stock_atomic(uuid, uuid, jsonb, jsonb)
  to service_role;
update public.products
set preparation_area = 'kitchen'
where preparation_area not in ('kitchen', 'bar', 'pastry');

do $$
begin
  if not exists (
    select 1
    from pg_catalog.pg_constraint
    where conname = 'products_preparation_area_check'
      and conrelid = 'public.products'::regclass
  ) then
    alter table public.products
      add constraint products_preparation_area_check
      check (preparation_area in ('kitchen', 'bar', 'pastry'));
  end if;
end;
$$;

create table if not exists public.order_production_tickets (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.restaurant_units(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  preparation_area text not null check (preparation_area in ('kitchen', 'bar', 'pastry')),
  status text not null default 'new' check (status in ('new', 'preparing', 'ready')),
  started_at timestamptz,
  ready_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (order_id, preparation_area)
);

alter table public.order_production_tickets enable row level security;

create index if not exists idx_order_production_tickets_unit_status
  on public.order_production_tickets(unit_id, status, updated_at);

insert into public.order_production_tickets (
  unit_id,
  order_id,
  preparation_area,
  status,
  started_at,
  ready_at,
  updated_at
)
select distinct
  orders.unit_id,
  orders.id,
  products.preparation_area,
  case
    when orders.status in ('ready', 'delivered', 'paid') then 'ready'
    when orders.status = 'preparing' then 'preparing'
    else 'new'
  end,
  case when orders.status in ('preparing', 'ready', 'delivered', 'paid') then orders.opened_at end,
  case when orders.status in ('ready', 'delivered', 'paid') then coalesce(orders.closed_at, now()) end,
  now()
from public.orders orders
join public.order_items order_item on order_item.order_id = orders.id
join public.products products on products.id = order_item.product_id
where orders.status <> 'cancelled'
on conflict (order_id, preparation_area) do nothing;

create or replace function public.ensure_order_production_ticket()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order record;
  v_area text;
begin
  select orders.unit_id
  into v_order
  from public.orders orders
  where orders.id = new.order_id;

  select products.preparation_area
  into v_area
  from public.products products
  where products.id = new.product_id;

  if v_order.unit_id is null or v_area is null then
    raise exception 'Nao foi possivel criar a fila de producao do item';
  end if;

  insert into public.order_production_tickets (
    unit_id,
    order_id,
    preparation_area,
    status,
    started_at,
    ready_at,
    updated_at
  ) values (
    v_order.unit_id,
    new.order_id,
    v_area,
    'new',
    null,
    null,
    now()
  )
  on conflict (order_id, preparation_area) do nothing;

  return new;
end;
$$;

revoke all on function public.ensure_order_production_ticket()
  from public, anon, authenticated;

drop trigger if exists order_items_ensure_production_ticket on public.order_items;
create trigger order_items_ensure_production_ticket
after insert on public.order_items
for each row execute function public.ensure_order_production_ticket();

create or replace function public.guard_order_completion_with_production()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.status = 'paid' and old.status <> 'paid' and exists (
    select 1
    from public.order_production_tickets ticket
    where ticket.order_id = new.id and ticket.status <> 'ready'
  ) then
    raise exception 'Pedido ainda possui pracas em producao';
  end if;

  return new;
end;
$$;

revoke all on function public.guard_order_completion_with_production()
  from public, anon, authenticated;

drop trigger if exists orders_guard_production_completion on public.orders;
create trigger orders_guard_production_completion
before update of status on public.orders
for each row execute function public.guard_order_completion_with_production();

create or replace function public.advance_production_ticket_atomic(
  p_unit_id uuid,
  p_actor_profile_id uuid,
  p_order_id uuid,
  p_preparation_area text,
  p_status text
)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_order record;
  v_ticket record;
  v_order_status text;
begin
  if p_preparation_area not in ('kitchen', 'bar', 'pastry')
    or p_status not in ('preparing', 'ready') then
    raise exception 'Praca ou status de producao invalido';
  end if;

  select orders.id, orders.status
  into v_order
  from public.orders orders
  where orders.id = p_order_id and orders.unit_id = p_unit_id
  for update;

  if not found then
    raise exception 'Pedido nao pertence a unidade';
  end if;

  if v_order.status not in ('new', 'preparing', 'ready') then
    raise exception 'Pedido nao esta disponivel para producao';
  end if;

  select ticket.id, ticket.status
  into v_ticket
  from public.order_production_tickets ticket
  where ticket.order_id = p_order_id
    and ticket.unit_id = p_unit_id
    and ticket.preparation_area = p_preparation_area
  for update;

  if not found then
    raise exception 'Praca de producao nao encontrada para o pedido';
  end if;

  if v_ticket.status = p_status then
    return v_order.status;
  end if;

  if not (
    (v_ticket.status = 'new' and p_status = 'preparing')
    or (v_ticket.status = 'preparing' and p_status = 'ready')
  ) then
    raise exception 'Transicao de producao invalida';
  end if;

  update public.order_production_tickets
  set status = p_status,
      started_at = case when p_status = 'preparing' then coalesce(started_at, now()) else started_at end,
      ready_at = case when p_status = 'ready' then now() else null end,
      updated_at = now()
  where id = v_ticket.id;

  if not exists (
    select 1
    from public.order_production_tickets ticket
    where ticket.order_id = p_order_id and ticket.status <> 'ready'
  ) then
    v_order_status := 'ready';
  elsif exists (
    select 1
    from public.order_production_tickets ticket
    where ticket.order_id = p_order_id and ticket.status in ('preparing', 'ready')
  ) then
    v_order_status := 'preparing';
  else
    v_order_status := 'new';
  end if;

  update public.orders
  set status = v_order_status::public.order_status
  where id = p_order_id and unit_id = p_unit_id;

  insert into public.audit_events (
    unit_id,
    actor_profile_id,
    action,
    entity_type,
    entity_id,
    metadata
  ) values (
    p_unit_id,
    p_actor_profile_id,
    'production.advanced',
    'order',
    p_order_id,
    jsonb_build_object('preparation_area', p_preparation_area, 'status', p_status)
  );

  return v_order_status;
end;
$$;

revoke all on function public.advance_production_ticket_atomic(uuid, uuid, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.advance_production_ticket_atomic(uuid, uuid, uuid, text, text)
  to service_role;
