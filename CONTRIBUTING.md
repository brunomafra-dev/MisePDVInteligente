# Contributing

Obrigado por contribuir com o Mise PDV Inteligente.

## Fluxo local

1. Instale as dependencias com `npm ci`.
2. Rode `npm run check` antes de abrir alteracoes.
3. Para testes de dominio, rode `npm test`.
4. Para smoke visual local, rode `npm run test:browser` com o app disponivel.

## Padroes

- Mantenha mudancas pequenas e focadas.
- Preserve comportamento, layout e UX quando a tarefa for de engenharia interna.
- Use TypeScript estrito e evite `any`.
- Centralize regras de negocio em `src/lib` ou `src/features`, nao em rotas quando houver alternativa simples.
- Nunca exponha secrets no cliente. Apenas variaveis `NEXT_PUBLIC_*` podem ir para browser bundles.

## Banco de dados

Alteracoes de schema devem ser documentadas em `supabase/schema.sql` e revisadas quanto a RLS, policies, indices e isolamento multi-tenant.
