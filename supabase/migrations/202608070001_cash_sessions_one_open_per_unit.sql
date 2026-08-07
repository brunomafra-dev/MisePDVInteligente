-- Garante, no banco, que dois terminais nao abram caixas concorrentes na mesma unidade.
-- Se este comando encontrar duplicatas preexistentes, revise e feche o turno incorreto
-- antes de executar novamente; a migracao nao escolhe um caixa para encerrar sozinha.
create unique index if not exists cash_sessions_one_open_per_unit
  on public.cash_sessions(unit_id)
  where status = 'open';
