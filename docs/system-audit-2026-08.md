# Auditoria do Mise — agosto de 2026

## Resumo executivo

O Mise tem uma base adequada para demonstracao e piloto controlado: autenticacao Supabase, perfis por unidade, RBAC centralizado, validacao de payloads, rate limit, planos modulares e testes automatizados. A proposta comercial faz sentido para restaurantes, cafes, lanchonetes e pequenas operacoes de food service.

Ele ainda nao deve ser tratado como fonte financeira definitiva para muitos clientes simultaneos. O principal proximo passo e um **sprint de confianca**, antes de adicionar novos marketplaces ou modulos: transacoes atomicas, idempotencia, caixa por turno, RLS revisada, auditoria e um catalogo unico entre PDV e delivery.

## Correcoes feitas nesta revisao

- Identidade alterada para **Bistrô Alameda** no codigo, no delivery e nos registros pontuais da base ativa; slugs antigos redirecionam para a URL canonica.
- Cardapio e identidade visual foram trocados por uma demonstracao curta e variada de bistro; a captura e o logo publicos da marca anterior foram removidos.
- Pedidos antigos de teste em delivery e balcao que distorciam o tempo da fila foram removidos pontualmente; o estoque do pedido de balcao foi recomposto sem executar o seed destrutivo.
- O indicador da cozinha agora se chama `Idade media da fila`, deixando claro que mede pedidos ainda ativos, nao desempenho historico concluido.
- Estoque automatico passa a ser calculado no servidor a partir de itens e fichas tecnicas. Movimentos enviados pelo navegador nao comandam mais a baixa.
- Ingredientes usados na baixa sao conferidos dentro da unidade e lotes vencidos nao sao consumidos.
- Unidade do delivery agora e resolvida por ID explicito e falha fechado; nunca usa a primeira unidade do banco.
- A consulta publica de pedidos tambem exige a unidade canonica do delivery, alem do UUID e telefone do cliente.
- Menu e disponibilidade do delivery falham fechado quando a unidade ou o Supabase estao indisponiveis.
- Pagamento manual valida pedido, mesa, estado, idempotencia e saldo integral antes de marcar como pago.
- Balcao, mesa e delivery registram a forma de pagamento realmente escolhida; o fechamento nao classifica mais tudo como dinheiro ou Pix.
- O caixa recebe um resumo sem PII dos pagamentos delivery em dinheiro, mantendo a gaveta exibida igual ao calculo do servidor.
- Transicoes de pedido foram limitadas e `Entregue -> Pago` nao ocorre mais sem pagamento.
- Mercado Pago e NFC-e agora exigem sessao, permissao, unidade e valores conferidos com o pedido.
- Assinatura Mercado Pago usa o timestamp oficial em segundos; a chave de idempotencia cabe no limite do provedor e o endpoint aceita apenas Pix ate existir tokenizacao segura de cartao.
- Webhook Mercado Pago valida HMAC, consulta o pagamento canonico no provedor e aplica deduplicacao basica.
- Emissao NFC-e real foi bloqueada de forma segura enquanto nao existir cadastro tributario por produto e emitente por tenant; o sistema nao apresenta mais uma nota incompleta como autorizada.
- WhatsApp deriva telefone, consentimento, template utilitario e parametros do pedido no servidor; a resposta da Meta e tratada como `queued`, nao como entrega confirmada.
- O modo mock de pagamento, fiscal e WhatsApp agora prevalece mesmo se houver credenciais no ambiente e e recusado em producao; desenvolvimento nao chama uma conta real por acidente.
- Mercado Pago real so cria cobranca quando token e segredo de webhook estao presentes, evitando receber um Pix que o sistema nao consiga conciliar.
- Preco historico de item comum passa a ser gravado no pedido a partir do produto do servidor.
- Pizza montada leva configuracao estruturada e o servidor recalcula nome e preco; nome customizado nao libera mais preco arbitrario.
- Desconto exige gerente/dono e nao pode ultrapassar o subtotal canonico.
- Dados enviados para caixa, cozinha e estoque foram reduzidos conforme menor privilegio.
- Fechamento de caixa calcula dinheiro recebido no servidor; o valor esperado do navegador nao e mais autoritativo.
- Caixa pode ser aberto novamente com fundo inicial; venda presencial, acrescimo de itens e recebimento manual falham fechado sem sessao aberta.
- A interface so apresenta abertura/fechamento depois da confirmacao do servidor. Falhas cancelam comandos que ja estavam enfileirados, possuem timeout e reconciliam o estado com o banco.
- Uma constraint parcial garante no schema uma unica sessao de caixa aberta por unidade. A migration correspondente precisa ser aplicada em bancos existentes.
- Pedidos integralmente descontados ou ja quitados podem ser encerrados pelo caixa sem criar um pagamento ficticio de valor zero.
- Pedidos de mesa exigem mesa livre, pedidos de outros canais nao podem carregar mesa ou taxa de entrega, e constraints impedem duas comandas ativas na mesma mesa e codigos repetidos na unidade.
- O delivery ganhou contador atomico de codigo por unidade; enquanto a migration ainda nao existe, usa um identificador temporario aleatorio em vez de varrer pedidos antigos.
- Dados locais do consumidor ganharam migracao dos slugs antigos, retencao maxima de 180 dias e opcao de exclusao. A tela deixou de chamar esse atalho local de autenticacao real.
- Falha ao salvar dados opcionais no navegador depois do checkout nao transforma mais um pedido ja criado em erro nem oferece um retry que o duplicaria.
- Referencias locais inexistentes sao reconciliadas com o servidor, expiram em 90 dias e o cardapio ganhou tentativa de reconexao.
- Dependencias atualizadas para Next.js 16.3 e auditoria npm sem vulnerabilidades conhecidas.
- CI agora executa testes, alem de lint, TypeScript e build.
- Headers basicos contra clickjacking, MIME sniffing e uso indevido de recursos do navegador foram adicionados.

## Riscos que ainda impedem escala segura

### 1. Transacoes e concorrencia

Pedido, itens, estoque, lotes, mesa e pagamento ainda envolvem mais de uma operacao PostgREST. A validacao melhorou, mas uma queda entre chamadas pode deixar estado parcial. A baixa FEFO tambem precisa de bloqueio concorrente (`FOR UPDATE`).

**Proximo incremento:** criar funcoes Postgres transacionais para `create_order`, `append_order_items`, `settle_order`, `adjust_stock`, `create_delivery_order` e `close_cash`.

### 2. Isolamento no banco

As APIs conferem unidade, mas usam `service_role`. Faltam policies RLS versionadas e constraints compostas que imponham o mesmo tenant em pedido, mesa, cliente, produto, ingrediente e movimento.

**Proximo incremento:** migrations imutaveis, memberships organizacao/unidade, RLS por membership e testes cross-tenant reais.

### 3. Caixa e estados do pedido

A abertura e o fechamento basicos existem, mas ainda faltam valor contado, diferenca, sangria, suprimento, estorno e vinculo de cada pagamento a uma sessao. Producao, entrega e pagamento usam um unico status de pedido; um Pix antecipado pode encerrar visualmente a fila antes da producao.

**Proximo incremento:** separar `production_status`, `fulfillment_status` e `payment_status`, guardar timestamps e historico de transicoes e ligar pagamentos ao turno.

### 4. Catalogo e producao

O delivery publico ainda usa catalogo estatico e converte itens em um produto tecnico. Isso impede ficha tecnica, estoque, CMV e praca corretos. O campo `preparation_area` existe, mas o KDS ainda nao cria filas separadas para cozinha, bar e confeitaria.

**Proximo incremento:** catalogo unico com produtos, variantes, complementos, disponibilidade, ficha tecnica e praca compartilhados entre PDV e storefront.

### 5. Integracoes externas

Mercado Pago ainda precisa de `payment_intents`, chave por tentativa, `external_id` unico, inbox de webhook, conciliacao de estorno/chargeback e conta recebedora por tenant. NFC-e precisa de emitente, NCM, CFOP, CST/CSOSN, PIS/COFINS e regras aprovadas pelo contador no banco. WhatsApp precisa de outbox, deduplicacao e webhook para `delivered/read/failed`. Hoje as credenciais reais ainda sao globais por ambiente, inadequadas para o segundo restaurante.

**Proximo incremento:** modelar `integration_accounts`, `payment_intents`, `provider_events`, `fiscal_product_profiles` e `message_outbox`, com segredos cifrados e workers idempotentes.

### 6. Sincronizacao e observabilidade

A tela carrega um conjunto grande de dados e repete polling integral. O polling nao aplica snapshot enquanto ha mutacao em curso, e falhas restauram o servidor ou recarregam a tela, mas a maior parte da interface continua otimista e ainda precisa de estado explicito de `salvando/salvo/falhou`, versao por agregado e resolucao de conflitos entre terminais.

**Proximo incremento:** endpoints paginados por contexto, read models, Realtime apenas para filas ativas, `version` por agregado, logs estruturados, Sentry/telemetria e alertas de falha de receita.

## Sprint de confianca recomendado

1. **Semana 1 — banco:** migrations, constraints tenant-aware, idempotency keys, eventos de auditoria e modelo de caixa.
2. **Semana 2 — comandos atomicos:** pedido, pagamento, estoque, mesa, delivery e fechamento em RPCs transacionais.
3. **Semana 3 — interface operacional:** contagem de caixa, metodo de pagamento, cancelamento/estorno, estados separados e feedback real de persistencia.
4. **Semana 4 — catalogo e integracoes:** unificar delivery/PDV, separar pracas do KDS, criar intents/outboxes e testar cargo, tenant, concorrencia, retry e falhas injetadas.

## Evolucao de produto depois do nucleo confiavel

- Onboarding guiado que cria organizacao, unidade, owner e catalogo inicial em uma unica transacao.
- Convites, suspensao, reset de senha, MFA para owners e permissoes personalizadas sobre templates de cargo.
- Trial e cobranca recorrente com entitlement no banco, limites por plano e medicao de uso.
- Painel de suporte com auditoria e acesso assistido, nunca compartilhamento de senha.
- Multiunidade e consolidacao por organizacao somente depois do isolamento tenant estar automatizado.
- Backup externo, teste de restauracao, objetivos de recuperacao e runbooks de incidente.
- Metricas de negocio: ativacao, primeiro pedido, primeira ficha tecnica, volume semanal, tempo de suporte e churn.

## Operacao segura

- Nunca executar `supabase/seed.sql` na producao: ele apaga e recria o dataset da unidade demo.
- Em uma base existente, aplicar `supabase/migrations/202608070001_cash_sessions_one_open_per_unit.sql` antes de liberar abertura de caixa em mais de um terminal.
- Aplicar tambem `supabase/migrations/202608070002_order_invariants.sql` para impor codigo unico e uma unica comanda ativa por mesa.
- Aplicar `supabase/migrations/202608070003_order_code_counter.sql` para ativar a alocacao atomica e sequencial de codigo no delivery.
- Configurar `MISE_DELIVERY_UNIT_ID` explicitamente por ambiente; em producao o delivery falha fechado quando ela nao existe.
- Para Mercado Pago real, configurar tambem `MERCADO_PAGO_WEBHOOK_SECRET`; sem a chave o webhook falha fechado.
- Manter NFC-e real desabilitada ate o cadastro tributario por produto e a conta fiscal por tenant estarem versionados e homologados.
- Usar `INTEGRATIONS_MODE=mock` somente em desenvolvimento ou testes; o modo e recusado em producao.
- Separar Supabase, credenciais e webhooks de desenvolvimento, staging e producao.
