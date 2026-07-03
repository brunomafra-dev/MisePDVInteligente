# Engineering Audit

Data: 2026-07-03

## Escopo

Auditoria de engenharia sem criacao de funcionalidades, sem mudanca visual, sem mudanca de UX e sem alteracao de regras de negocio.

## Pontos encontrados

- Estrutura: o projeto usa `src/app` para App Router e APIs, `src/features` para delivery proprio, `src/lib` para dominio/infra, `supabase` para schema/seed e `tests` para testes unitarios/smoke.
- Componentes: ha componentes reutilizaveis pequenos em `src/components/ui`, mas `src/components/mise-app.tsx` concentra 4697 linhas e mistura muitas areas operacionais.
- Features: `src/features/delivery-proprio/delivery-site.tsx` tem 1492 linhas e tambem concentra estado, checkout e renderizacao.
- APIs: as rotas usam helpers compartilhados para payload e rate limit. A rota `src/app/api/mise/mutations/route.ts` tem 802 linhas e acumula autorizacao, persistencia e mapeamento SQL.
- Supabase: clientes server/browser sao lazy, o que e adequado para build. RLS esta habilitado em todas as tabelas versionadas.
- Tipagem: `strict` esta ativo e nao ha uso relevante de `any` explicito. A validacao inicial encontrou apenas um erro de narrowing em teste.
- Performance: Next.js App Router, fontes via `next/font` e imagens estaticas em `public`. O maior risco de bundle/hydration esta nos grandes client components.
- Dependencias: Next.js foi atualizado de `16.2.4` para `16.2.10` por alertas de seguranca. `tsx` foi atualizado para consumir `esbuild` corrigido. O audit residual fica em `postcss` transitivo dentro do Next.
- Warnings: `npm run lint` passou sem warnings. `typecheck` falhava antes do ajuste no teste.
- Arquivos mortos: nao foram encontrados TODOs relevantes nem arquivos claramente mortos nesta passada.

## Oportunidades futuras

- Quebrar `mise-app.tsx` por modulo: pedidos, caixa, cozinha, estoque, usuarios, planos e fiscal.
- Extrair reducers/hooks de estado operacional para reduzir re-renderizacoes e facilitar testes.
- Separar a rota de mutacoes em autorizacao, handlers por tipo de mutacao e repositorios Supabase.
- Gerar tipos do Supabase e aplicar `SupabaseClient<Database>` em clients e queries.
- Criar policies RLS explicitas por tabela antes de operacao multi-tenant real com acesso direto pelo anon key.
- Adicionar testes de autorizacao por papel/unidade para as rotas de mutacao.
- Avaliar dynamic imports para areas administrativas menos usadas do app autenticado.
- Adicionar bundle analysis em sprint dedicada, sem mexer em UX.

## Riscos

- O app depende de service role nas rotas server para persistencia; qualquer falha de autorizacao em API vira risco multi-tenant.
- RLS esta habilitado, mas o schema versionado nao declara policies de acesso de usuarios finais.
- `security_rate_limits` depende de funcao `security definer`; manter grants restritos e search path fixo e essencial.
- Componentes muito grandes aumentam risco de regressao e dificultam revisao.
- `npm audit` ainda reporta 2 vulnerabilidades moderadas em `postcss` transitivo de `next`; o fix sugerido por `npm audit --force` faria downgrade quebrado para `next@9.3.3`, entao nao foi aplicado.

## Nota atual

7.5/10.

Base solida para MVP SaaS: TypeScript estrito, App Router atual, Supabase lazy, validacao de payload, rate limit e testes de dominio. Para maturidade Staff/producao multi-tenant, o principal salto esta em modularizacao, policies RLS explicitas, tipos gerados do banco, mais testes de autorizacao e observabilidade.
