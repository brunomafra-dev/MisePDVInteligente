import Link from "next/link";
import type { Metadata } from "next";
import {
  ArrowRight,
  BarChart3,
  ChefHat,
  MessageCircleMore,
  PackageCheck,
  ReceiptText,
  ShoppingCart,
  Table2,
  Truck,
} from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { addonPlans, corePlans } from "@/lib/commercial-plans";

export const metadata: Metadata = {
  title: "Site | Mise",
  description: "Landing page do Mise com planos, produto, funcoes, suporte e documentos legais.",
};

const featureCards = [
  {
    icon: ShoppingCart,
    title: "PDV e atendimento",
    text: "Balcao, comandas, mesas abertas e fechamento no mesmo fluxo, sem gambiarra entre telas.",
  },
  {
    icon: Table2,
    title: "Mesas e consumo",
    text: "Abra mesa, lance mais itens depois, gere conta e finalize no caixa com historico claro.",
  },
  {
    icon: Truck,
    title: "Delivery proprio",
    text: "Pedido proprio dentro do Mise, com base pronta para site de delivery e taxa configuravel.",
  },
  {
    icon: ChefHat,
    title: "Cozinha",
    text: "Fila por status, tempo medio, pedidos mais antigos e passagem simples entre preparo e pronto.",
  },
  {
    icon: PackageCheck,
    title: "Estoque e validade",
    text: "Recebimento, lotes, FEFO, baixa automatica por ficha tecnica e menos desperdicio na cozinha.",
  },
  {
    icon: BarChart3,
    title: "CMV e relatorios",
    text: "Faturamento, ticket, perdas e custo por produto para decidir com numero e nao no feeling.",
  },
  {
    icon: ReceiptText,
    title: "Recibo nao fiscal",
    text: "Conta e recibo para operacao diaria. NFC-e entra como setup fiscal separado.",
  },
  {
    icon: MessageCircleMore,
    title: "WhatsApp guiado",
    text: "Status de pedido e base para agente IA como add-on, sem inflar o plano de entrada.",
  },
];

const functionBands = [
  {
    eyebrow: "Operacao",
    title: "Do pedido ate a conta sem resquicio entre telas",
    text: "O Mise nasceu para o restaurante que quer parar de se adaptar ao sistema. Atendimento, mesas, balcao e delivery seguem a logica real da casa.",
    bullets: [
      "Atendimento para relancar itens em mesas ja abertas",
      "Mesas livres, em consumo e em fechamento",
      "Delivery separado da operacao do salao",
    ],
  },
  {
    eyebrow: "Cozinha e estoque",
    title: "Controle de producao e insumo no mesmo produto",
    text: "Nao adianta vender mais e perder na cozinha. A estrutura do Mise conecta pedido, ficha tecnica, baixa de estoque, validade e divergencia.",
    bullets: [
      "Baixa automatica por receita",
      "Lotes por fornecedor, data e validade",
      "Alertas de minimo e itens proximos do vencimento",
    ],
  },
  {
    eyebrow: "Crescimento",
    title: "Base pronta para fiscal, pagamento e WhatsApp sem misturar tudo",
    text: "Fiscal, marketplaces e WhatsApp foram pensados como modulos separados para proteger a margem e deixar a entrada acessivel.",
    bullets: [
      "NFC-e por setup fiscal assistido",
      "Marketplaces como add-ons pagos",
      "WhatsApp status e IA como extensoes comerciais",
    ],
  },
];

export default function Home() {
  return (
    <main className="min-h-screen bg-[linear-gradient(180deg,#f5f7f3_0%,#eef3ee_48%,#f8fafc_100%)] text-foreground">
      <section className="border-b border-border/60">
        <div className="mx-auto flex w-full max-w-[1180px] items-center justify-between px-5 py-5 sm:px-8">
          <div className="flex items-center gap-3">
            <BrandMark />
            <div>
              <p className="text-sm font-semibold">Mise PDV Inteligente</p>
              <p className="text-xs text-muted-foreground">
                Operação inteligente para restaurantes
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Link
              className="hidden rounded-md px-3 py-2 text-sm text-muted-foreground transition hover:bg-white/70 hover:text-foreground sm:inline-flex"
              href="/suporte"
            >
              Suporte
            </Link>
            <Link
              className="hidden rounded-md px-3 py-2 text-sm text-muted-foreground transition hover:bg-white/70 hover:text-foreground md:inline-flex"
              href="/termos-de-uso"
            >
              Termos
            </Link>
            <a
              className="hidden rounded-md px-3 py-2 text-sm text-muted-foreground transition hover:bg-white/70 hover:text-foreground lg:inline-flex"
              href="#planos"
            >
              Planos
            </a>
            <Link href="/">
              <Button>Entrar no app</Button>
            </Link>
          </div>
        </div>
      </section>

      <section className="overflow-hidden">
        <div className="mx-auto grid w-full max-w-[1180px] gap-10 px-5 py-12 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:py-18">
          <div className="relative">
            <div className="absolute -left-16 top-6 h-40 w-40 rounded-full bg-[rgba(217,111,63,0.12)] blur-3xl" />
            <div className="absolute left-28 top-40 h-52 w-52 rounded-full bg-[rgba(34,112,82,0.12)] blur-3xl" />
            <div className="relative">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="success">SaaS para operacoes de alimentacao</Badge>
                <Badge variant="neutral">PDV + cozinha + estoque</Badge>
                <Badge variant="warning">A partir de R$59,90/mes</Badge>
              </div>
              <h1 className="mt-5 max-w-[12ch] text-4xl font-semibold leading-none tracking-tight sm:text-5xl">
                Mise PDV Inteligente
              </h1>
              <p className="mt-5 max-w-3xl text-base leading-7 text-muted-foreground sm:text-lg">
                Operação inteligente para restaurantes, pizzarias e lanchonetes que precisam vender,
                produzir, controlar insumo e entender CMV sem cair num software pesado demais para a
                rotina. O fiscal, marketplaces e WhatsApp entram como modulos opcionais quando fizer
                sentido.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link href="/">
                  <Button className="h-11 px-5 text-sm">
                    Ver demonstracao
                    <ArrowRight />
                  </Button>
                </Link>
                <a href="#planos">
                  <Button variant="outline" className="h-11 px-5 text-sm">
                    Ver planos
                  </Button>
                </a>
                <a href="#funcoes">
                  <Button variant="outline" className="h-11 px-5 text-sm">
                    Entender funcoes
                  </Button>
                </a>
              </div>
            </div>
          </div>

          <div className="relative">
            <div className="rounded-[28px] border border-[rgba(18,45,34,0.12)] bg-white/78 p-3 shadow-[0_35px_80px_-55px_rgba(15,23,42,0.5)] backdrop-blur">
              <div className="overflow-hidden rounded-[22px] border border-border bg-[#f7f8f5]">
                <div className="flex items-center justify-between border-b border-border bg-white px-5 py-4">
                  <div className="flex items-center gap-3">
                    <BrandMark />
                    <div>
                      <p className="text-sm font-semibold">Bistrô Alameda</p>
                      <p className="text-xs text-muted-foreground">Visao geral da operacao</p>
                    </div>
                  </div>
                  <Badge variant="neutral">Demonstração</Badge>
                </div>
                <div className="grid gap-3 p-4 sm:grid-cols-3">
                  {[
                    ["Vendas no exemplo", "R$ 3.842,50"],
                    ["Pedidos no exemplo", "12"],
                    ["CMV estimado", "31,8%"],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-xl border border-border bg-white p-4">
                      <p className="text-xs text-muted-foreground">{label}</p>
                      <p className="mt-2 text-xl font-semibold">{value}</p>
                    </div>
                  ))}
                </div>
                <div className="grid gap-3 px-4 pb-4 md:grid-cols-[1.2fr_0.8fr]">
                  <div className="rounded-xl border border-border bg-white p-4">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold">Pedidos recentes</p>
                      <Badge variant="neutral">Dados ilustrativos</Badge>
                    </div>
                    <div className="mt-3 grid gap-2 text-sm">
                      {[
                        ["#184 · Mesa 07", "Em preparo"],
                        ["#183 · Balcao", "Pronto"],
                        ["#182 · Delivery", "Confirmado"],
                      ].map(([order, status]) => (
                        <div
                          key={order}
                          className="flex items-center justify-between rounded-lg bg-muted/40 px-3 py-2.5"
                        >
                          <span className="font-medium">{order}</span>
                          <span className="text-muted-foreground">{status}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-xl border border-border bg-[#153d2d] p-4 text-white">
                    <p className="text-sm font-semibold">Cozinha</p>
                    <p className="mt-1 text-xs text-white/70">Fila atual por etapa</p>
                    <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                      {[
                        ["Novos", "4"],
                        ["Preparo", "6"],
                        ["Prontos", "2"],
                      ].map(([label, value]) => (
                        <div key={label} className="rounded-lg bg-white/10 px-2 py-3">
                          <p className="text-lg font-semibold">{value}</p>
                          <p className="text-[10px] text-white/70">{label}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-border/60 bg-white/60" id="funcoes">
        <div className="mx-auto w-full max-w-[1180px] px-5 py-12 sm:px-8">
          <div className="max-w-2xl">
            <p className="text-sm font-medium uppercase text-primary">O que cada funcao resolve</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight">
              Produto modular, mas pensado como uma operacao unica
            </h2>
            <p className="mt-3 text-base leading-7 text-muted-foreground">
              Em vez de vender um monte de tela solta, o Mise conecta atendimento, producao,
              estoque, fiscal e comunicacao como partes do mesmo fluxo.
            </p>
          </div>
          <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {featureCards.map(({ icon: Icon, title, text }) => (
              <Card key={title} className="h-full bg-white/90">
                <CardHeader>
                  <span className="flex size-11 items-center justify-center rounded-md border border-primary/15 bg-primary/10 text-primary">
                    <Icon className="size-5" />
                  </span>
                  <CardTitle className="pt-3">{title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm leading-6 text-muted-foreground">{text}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-[1180px] px-5 py-12 sm:px-8">
        <div className="grid gap-6 lg:grid-cols-3">
          {functionBands.map((band) => (
            <section
              key={band.title}
              className="rounded-[20px] border border-border bg-white/82 p-6 shadow-[0_24px_70px_-54px_rgba(15,23,42,0.45)]"
            >
              <p className="text-xs font-medium uppercase text-primary">{band.eyebrow}</p>
              <h3 className="mt-3 text-2xl font-semibold tracking-tight">{band.title}</h3>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">{band.text}</p>
              <div className="mt-5 space-y-2">
                {band.bullets.map((bullet) => (
                  <div
                    key={bullet}
                    className="rounded-md border border-border/80 bg-background/80 px-3 py-3 text-sm"
                  >
                    {bullet}
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </section>

      <section className="border-y border-border/60 bg-white/72" id="planos">
        <div className="mx-auto w-full max-w-[1180px] px-5 py-12 sm:px-8">
          <div className="max-w-3xl">
            <p className="text-sm font-medium uppercase text-primary">Planos Mise</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight">
              Entrada barata, modulos honestos e fiscal sem surpresa
            </h2>
            <p className="mt-3 text-base leading-7 text-muted-foreground">
              O plano base resolve a operacao sem embutir custos caros. Cozinha, estoque automatico,
              site proprio, fiscal, marketplaces e WhatsApp entram conforme a necessidade do
              restaurante.
            </p>
          </div>

          <div className="mt-8 grid gap-4 lg:grid-cols-2">
            {corePlans.map((plan) => (
              <Card
                key={plan.name}
                className={
                  plan.highlighted ? "h-full border-primary/35 bg-primary/5" : "h-full bg-white/92"
                }
              >
                <CardHeader>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <CardTitle>{plan.name}</CardTitle>
                      <p className="mt-2 text-sm leading-6 text-muted-foreground">
                        {plan.subtitle}
                      </p>
                    </div>
                    <Badge variant={plan.highlighted ? "success" : "neutral"}>{plan.price}</Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <ul className="grid gap-2 text-sm leading-6 text-muted-foreground">
                    {plan.includes.map((item) => (
                      <li
                        key={item}
                        className="rounded-md border border-border/80 bg-background/70 px-3 py-2"
                      >
                        {item}
                      </li>
                    ))}
                  </ul>
                  {plan.note ? (
                    <p className="mt-4 rounded-md border border-amber-200 bg-amber-50 px-3 py-3 text-sm leading-6 text-amber-950">
                      {plan.note}
                    </p>
                  ) : null}
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="mt-8">
            <h3 className="text-2xl font-semibold tracking-tight">Modulos adicionais</h3>
            <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {addonPlans.map((addon) => (
                <Card key={addon.name} className="h-full bg-white/92">
                  <CardHeader>
                    <CardTitle>{addon.name}</CardTitle>
                    <div className="flex flex-wrap gap-2 pt-2">
                      {addon.setup ? <Badge variant="neutral">{addon.setup}</Badge> : null}
                      <Badge variant="info">{addon.price}</Badge>
                    </div>
                    <p className="text-sm leading-6 text-muted-foreground">{addon.description}</p>
                  </CardHeader>
                  <CardContent>
                    <ul className="space-y-2 text-sm leading-6 text-muted-foreground">
                      {addon.includes.slice(0, 4).map((item) => (
                        <li key={item}>- {item}</li>
                      ))}
                    </ul>
                    {addon.note ? (
                      <p className="mt-4 text-xs leading-5 text-muted-foreground">{addon.note}</p>
                    ) : null}
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="border-t border-border/60 bg-[linear-gradient(180deg,rgba(255,255,255,0.35),rgba(232,241,236,0.9))]">
        <div className="mx-auto grid w-full max-w-[1180px] gap-8 px-5 py-12 sm:px-8 lg:grid-cols-[0.95fr_1.05fr]">
          <div>
            <p className="text-sm font-medium uppercase text-primary">Operacao demonstrativa</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight">
              Um restaurante completo para demonstrar o fluxo certo
            </h2>
            <p className="mt-4 text-base leading-7 text-muted-foreground">
              O Bistrô Alameda representa uma operação franco-brasileira contemporânea, com
              entradas, principais, confeitaria, vinhos e bar. Assim o Mise demonstra salão,
              produção e estoque em uma operação gastronômica completa.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              "Balcao, mesas, retirada e delivery no mesmo fluxo",
              "Entradas, principais, sobremesas e bebidas no mesmo cardápio",
              "Produção separada entre cozinha, bar e confeitaria",
              "Vinhos, drinks e produtos sem álcool com CMV rastreável",
              "Estoque, ficha técnica, validade e custo integrados",
              "Pedidos chegam à praça correta e ao caixa com valor correto",
            ].map((line) => (
              <div
                key={line}
                className="rounded-md border border-border bg-white/88 px-4 py-4 text-sm"
              >
                {line}
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-border/60 bg-white/80">
        <div className="mx-auto flex w-full max-w-[1180px] flex-wrap items-center justify-between gap-4 px-5 py-7 text-sm text-muted-foreground sm:px-8">
          <p>Mise PDV Inteligente. Minutas legais em revisao.</p>
          <nav className="flex flex-wrap gap-3">
            <Link className="hover:text-foreground" href="/termos-de-uso">
              Termos
            </Link>
            <Link className="hover:text-foreground" href="/politica-de-privacidade">
              Privacidade
            </Link>
            <Link className="hover:text-foreground" href="/politica-de-cookies">
              Cookies
            </Link>
            <Link className="hover:text-foreground" href="/acordo-de-tratamento-de-dados">
              Acordo LGPD
            </Link>
            <Link className="hover:text-foreground" href="/suporte">
              Suporte
            </Link>
          </nav>
        </div>
      </footer>
    </main>
  );
}
