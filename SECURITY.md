# Security Policy

## Supported Versions

Este projeto acompanha a branch `main` como linha principal de manutencao.

## Reporting a Vulnerability

Nao abra issues publicas com secrets, tokens, chaves ou passos de exploracao sensiveis.

Envie o relato para o mantenedor do repositorio com:

- descricao objetiva do risco;
- arquivos, rotas ou tabelas afetadas;
- impacto estimado;
- passos minimos de reproducao;
- sugestao de mitigacao, se houver.

## Baseline de seguranca

- Arquivos `.env*` ficam fora do Git, exceto `.env.example`.
- Rotas de mutacao devem validar payload, autenticar usuario, autorizar unidade e aplicar rate limit.
- Supabase deve manter RLS habilitado e policies revisadas antes de uso multi-tenant real.
- Dependencias devem ser revisadas com Dependabot, CodeQL e `npm run security:audit`.
