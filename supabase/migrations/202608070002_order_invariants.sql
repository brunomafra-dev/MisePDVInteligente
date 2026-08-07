-- Impede codigos repetidos na mesma unidade e duas comandas ativas na mesma mesa.
-- Revise eventuais duplicatas preexistentes antes de aplicar; a migration falha fechado.
create unique index if not exists orders_unit_code_key
  on public.orders(unit_id, code);

create unique index if not exists orders_one_active_per_table
  on public.orders(table_id)
  where table_id is not null and status not in ('paid', 'cancelled');
