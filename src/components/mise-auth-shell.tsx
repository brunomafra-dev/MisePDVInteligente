"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { BrandMark } from "@/components/brand-mark";
import { MiseApp } from "@/components/mise-app";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";
import type { Role, MiseData } from "@/lib/types";

type Profile = {
  id: string;
  name: string;
  role: Role;
  unitId: string;
};

type DataResponse = {
  data: MiseData;
  source: "supabase";
  message: string;
  profile: Profile;
};

type SignInResponse =
  { session: Session } | { error?: string; message?: string; retryAfterSeconds?: number };

function Field({
  label,
  name,
  type = "text",
  value,
  onChange,
  autoComplete,
  placeholder,
}: {
  label: string;
  name: string;
  type?: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete?: string;
  placeholder?: string;
}) {
  return (
    <label className="grid gap-2 text-sm font-medium">
      {label}
      <input
        className="h-10 rounded-md border border-border bg-background px-3 text-sm font-normal outline-none ring-ring transition focus:ring-2"
        autoComplete={autoComplete}
        name={name}
        placeholder={placeholder}
        required
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

export function MiseAuthShell() {
  const supabase = getSupabaseBrowserClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [session, setSession] = useState<Session | null>(null);
  const [data, setData] = useState<MiseData | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(() =>
    supabase ? "" : "Env vars publicas do Supabase nao configuradas.",
  );
  const [loading, setLoading] = useState(() => Boolean(supabase));
  const [submitting, setSubmitting] = useState(false);

  async function loadData(accessToken: string) {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/mise/data", {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const result = (await response.json().catch(() => null)) as
        DataResponse | { error?: string } | null;

      if (!response.ok || !result || !("data" in result)) {
        const errorMessage = result && "error" in result ? result.error : undefined;

        throw new Error(errorMessage ?? "Nao foi possivel carregar o Mise");
      }

      setData(result.data);
      setProfile(result.profile);
      setMessage(result.message);
    } catch (loadError) {
      setData(null);
      setProfile(null);
      setError(loadError instanceof Error ? loadError.message : "Nao foi possivel carregar o Mise");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!supabase) {
      return;
    }

    let mounted = true;

    supabase.auth.getSession().then(({ data: sessionData }) => {
      if (!mounted) return;

      const currentSession = sessionData.session;
      setSession(currentSession);

      if (currentSession) {
        void loadData(currentSession.access_token);
      } else {
        setLoading(false);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      setSession(currentSession);

      if (currentSession) {
        void loadData(currentSession.access_token);
      } else {
        setData(null);
        setProfile(null);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [supabase]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;

    setSubmitting(true);
    setError("");

    try {
      const response = await fetch("/api/auth/sign-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
        }),
      });
      const result = (await response.json().catch(() => null)) as SignInResponse | null;

      if (!response.ok || !result || !("session" in result)) {
        const errorMessage =
          result && "message" in result
            ? result.message
            : result && "error" in result
              ? result.error
              : undefined;

        setError(errorMessage ?? "Nao foi possivel entrar no Mise");
        return;
      }

      const { error: sessionError } = await supabase.auth.setSession({
        access_token: result.session.access_token,
        refresh_token: result.session.refresh_token,
      });

      if (sessionError) {
        setError(sessionError.message);
        return;
      }

      setSession(result.session);
      await loadData(result.session.access_token);
    } catch (signInError) {
      setError(
        signInError instanceof Error ? signInError.message : "Nao foi possivel entrar no Mise",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function signOut() {
    await supabase?.auth.signOut();
    setSession(null);
    setData(null);
    setProfile(null);
  }

  if (session && data && profile) {
    return (
      <MiseApp
        accessToken={session.access_token}
        currentUser={{ name: profile.name, role: profile.role }}
        dataSource={{ source: "supabase", message }}
        initialData={data}
        onLogout={signOut}
      />
    );
  }

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top_left,rgba(32,104,78,0.16),transparent_36%),linear-gradient(180deg,#f8fbf9,#eef4f1)] px-4 py-8 text-foreground">
      <div className="mx-auto grid min-h-[calc(100vh-4rem)] w-full max-w-5xl items-center gap-8 lg:grid-cols-[1.05fr_0.95fr]">
        <section className="hidden space-y-6 px-6 lg:block">
          <div className="flex items-center gap-3">
            <BrandMark />
            <div>
              <p className="text-lg font-semibold">Mise PDV Inteligente</p>
              <p className="text-sm text-muted-foreground">
                Operacao conectada, simples e confiavel
              </p>
            </div>
          </div>
          <div>
            <Badge variant="success">Acesso por funcao</Badge>
            <h1 className="mt-4 max-w-xl text-4xl font-semibold leading-tight tracking-tight">
              Cada pessoa acessa apenas o que precisa para trabalhar.
            </h1>
            <p className="mt-4 max-w-xl text-base leading-7 text-muted-foreground">
              Caixa, atendimento, cozinha, estoque e gestao operam na mesma base, com dados isolados
              por unidade e permissoes verificadas no servidor.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              "Pedidos de balcao e mesas",
              "Caixa e recebimentos",
              "Fila de producao",
              "Estoque e ficha tecnica",
            ].map((item) => (
              <div
                className="rounded-md border border-border/70 bg-white/70 px-4 py-3 text-sm"
                key={item}
              >
                {item}
              </div>
            ))}
          </div>
        </section>
        <Card className="w-full">
          <CardHeader>
            <div className="mb-3 flex items-center gap-2">
              <BrandMark />
              <div>
                <p className="text-sm font-semibold">Mise PDV Inteligente</p>
                <p className="text-xs text-muted-foreground">
                  Operação inteligente para restaurantes
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <CardTitle>Acesso operacional</CardTitle>
              <Badge variant="info">Acesso seguro</Badge>
            </div>
            <CardDescription>
              Entre com a conta criada pelo administrador da sua unidade.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {loading ? (
              <div className="rounded-md border border-border bg-muted/20 p-4 text-sm text-muted-foreground">
                Carregando sessao...
              </div>
            ) : (
              <form className="space-y-4" onSubmit={signIn}>
                <Field
                  autoComplete="email"
                  label="Email"
                  name="email"
                  placeholder="voce@restaurante.com"
                  value={email}
                  onChange={setEmail}
                />
                <Field
                  autoComplete="current-password"
                  label="Senha"
                  name="password"
                  type="password"
                  value={password}
                  onChange={setPassword}
                />
                {error && (
                  <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                    {error}
                  </div>
                )}
                <Button className="w-full" disabled={submitting} type="submit">
                  {submitting ? "Entrando..." : "Entrar"}
                </Button>
                <p className="text-center text-xs leading-5 text-muted-foreground">
                  Esqueceu o acesso? Fale com o administrador da unidade.
                </p>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
