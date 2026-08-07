-- Aloca codigos de pedido de forma atomica por unidade, sem varrer a tabela de pedidos.
create table if not exists public.order_counters (
  unit_id uuid primary key references public.restaurant_units(id) on delete cascade,
  last_code bigint not null default 100 check (last_code >= 100)
);

alter table public.order_counters enable row level security;

insert into public.order_counters (unit_id, last_code)
select
  orders.unit_id,
  greatest(
    coalesce(max(
      case
        when orders.code ~ '^[0-9]{1,18}$' then orders.code::bigint
        else null
      end
    ), 100),
    100
  )
from public.orders as orders
group by orders.unit_id
on conflict (unit_id) do update
  set last_code = greatest(order_counters.last_code, excluded.last_code);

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

drop trigger if exists orders_sync_counter on public.orders;
create trigger orders_sync_counter
after insert or update of code, unit_id on public.orders
for each row execute function public.sync_order_counter();
