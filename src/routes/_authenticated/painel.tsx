import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { AppHeader } from "@/components/AppHeader";
import { myRoleQuery } from "@/lib/role";

export const Route = createFileRoute("/_authenticated/painel")({
  head: () => ({
    meta: [
      { title: "Calendário | AtendLog" },
      { name: "description", content: "Calendário de janelas de atendimento logístico" },
      { property: "og:title", content: "Calendário | AtendLog" },
      { property: "og:description", content: "Calendário de janelas de atendimento logístico" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(myRoleQuery),
  component: Painel,
});

const KEYS = ["data", "settings", "blocks", "vehicles", "docks"] as const;

async function loadState(role: string) {
  const { data: rows, error } = await supabase.from("app_state").select("key,value");
  if (error) throw error;
  const state: Record<string, unknown> = {};
  rows?.forEach((r) => (state[r.key] = r.value));
  if (role === "transporter") {
    const { data: slots, error: e2 } = await supabase.rpc("busy_slots");
    if (e2) throw e2;
    state["data"] = slots ?? [];
  }
  return state;
}

function Painel() {
  const { data: me } = useSuspenseQuery(myRoleQuery);
  const frame = useRef<HTMLIFrameElement>(null);
  const last = useRef<Record<string, string>>({});

  useEffect(() => {
    if (!me.role) return;
    const role = me.role;
    async function onMessage(e: MessageEvent) {
      if (e.origin !== window.location.origin || e.source !== frame.current?.contentWindow) return;
      if (e.data?.type === "atendlog:ready") {
        try {
          const state = await loadState(role);
          KEYS.forEach((k) => (last.current[k] = JSON.stringify(state[k] ?? null)));
          frame.current?.contentWindow?.postMessage({ type: "atendlog:init", state, mode: role }, window.location.origin);
        } catch {
          toast.error("Não foi possível carregar os dados.");
        }
      }
      if (e.data?.type === "atendlog:create" && role === "transporter") {
        const { data, error } = await supabase.rpc("create_booking", { b: e.data.booking as Json });
        frame.current?.contentWindow?.postMessage(
          { type: "atendlog:created", rid: e.data.rid, booking: data, error: error ? error.message : null },
          window.location.origin,
        );
        if (!error) toast.success("Agendamento criado.");
      }
      if (e.data?.type === "atendlog:save" && role === "admin") {
        const st = e.data.state as Record<string, unknown>;
        const changed = KEYS.filter((k) => JSON.stringify(st[k] ?? null) !== last.current[k]);
        if (!changed.length) return;
        const { error } = await supabase.from("app_state").upsert(
          changed.map((k) => ({ key: k, value: (st[k] ?? []) as NonNullable<Json>, updated_at: new Date().toISOString() })),
        );
        if (error) toast.error("Erro ao salvar: " + error.message);
        else changed.forEach((k) => (last.current[k] = JSON.stringify(st[k] ?? null)));
      }
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [me.role]);

  return (
    <div className="flex h-screen flex-col bg-background">
      <AppHeader />
      {me.role ? (
        <iframe ref={frame} src="/atendlog.html" title="Calendário AtendLog" className="w-full flex-1 border-0" />
      ) : (
        <div className="grid flex-1 place-items-center p-6 text-center text-muted-foreground">
          Sua conta ainda não tem permissão de acesso. Fale com o administrador.
        </div>
      )}
    </div>
  );
}
