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
