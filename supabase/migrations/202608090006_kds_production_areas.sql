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
