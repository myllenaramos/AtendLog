import { createFileRoute, redirect } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppHeader } from "@/components/AppHeader";
import { myRoleQuery } from "@/lib/role";
import { Input } from "@/components/ui/input";

const logsQuery = queryOptions({
  queryKey: ["audit_logs"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("audit_logs")
      .select("id,created_at,user_email,action,details")
      .order("created_at", { ascending: false })
      .limit(1000);
    if (error) throw new Error(error.message);
    return data;
  },
});

export const Route = createFileRoute("/_authenticated/historico")({
  head: () => ({
    meta: [
      { title: "Histórico | AtendLog" },
      { name: "description", content: "Histórico de acessos e modificações do AtendLog" },
      { property: "og:title", content: "Histórico | AtendLog" },
      { property: "og:description", content: "Histórico de acessos e modificações do AtendLog" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: async ({ context }) => {
    const me = await context.queryClient.ensureQueryData(myRoleQuery);
    if (me.role !== "admin") throw redirect({ to: "/painel" });
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(logsQuery),
  component: Historico,
});

const KINDS = ["Todos", "Acessos", "Agendamentos", "Configurações", "Usuários"] as const;
function kindOf(a: string) {
  if (a === "Login" || a === "Logout") return "Acessos";
  if (a.startsWith("Agendamento")) return "Agendamentos";
  if (a.startsWith("Usuário")) return "Usuários";
  return "Configurações";
}

function Historico() {
  const { data } = useSuspenseQuery(logsQuery);
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<(typeof KINDS)[number]>("Todos");
  const term = q.trim().toLowerCase();
  const rows = data.filter(
    (r) =>
      (kind === "Todos" || kindOf(r.action) === kind) &&
      (!term || `${r.user_email} ${r.action} ${r.details ?? ""}`.toLowerCase().includes(term)),
  );
  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="mx-auto max-w-6xl p-5">
        <h1 className="mb-1 text-2xl font-bold">Histórico</h1>
        <p className="mb-4 text-sm text-muted-foreground">Acessos e modificações no app (últimos 1000 registros).</p>
        <div className="mb-4 flex flex-wrap gap-2">
          <Input placeholder="Buscar por usuário, ação, doca, placa…" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-sm" />
          <select className="rounded-md border border-input bg-card px-3 text-sm" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
            {KINDS.map((k) => <option key={k}>{k}</option>)}
          </select>
        </div>
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted text-left">
              <tr><th className="p-3">Data/hora</th><th className="p-3">Usuário</th><th className="p-3">Ação</th><th className="p-3">Detalhes</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-border">
                  <td className="whitespace-nowrap p-3">{new Date(r.created_at).toLocaleString("pt-BR")}</td>
                  <td className="p-3">{r.user_email ?? "—"}</td>
                  <td className="p-3 font-medium">{r.action}</td>
                  <td className="p-3 text-muted-foreground">{r.details ?? ""}</td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={4} className="p-6 text-center text-muted-foreground">Nenhum registro.</td></tr>}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}
