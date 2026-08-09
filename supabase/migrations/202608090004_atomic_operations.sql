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
