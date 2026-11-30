import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { myRoleQuery, ROLE_LABEL } from "@/lib/role";
import { Button } from "@/components/ui/button";

export function AppHeader() {
  const { data } = useSuspenseQuery(myRoleQuery);
  const qc = useQueryClient();
  const navigate = useNavigate();
  async function signOut() {
    await qc.cancelQueries();
    const { data: u } = await supabase.auth.getUser();
    if (u.user) await supabase.from("audit_logs").insert({ user_id: u.user.id, user_email: u.user.email ?? null, action: "Logout" });
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-5 py-3">
      <div className="flex items-center gap-3">
        <div className="grid h-10 w-10 place-items-center rounded-xl bg-primary text-xl text-primary-foreground">▦</div>
        <div>
          <b className="text-lg">
            Atend<span className="text-primary">Log</span>
          </b>
          <small className="block text-xs text-muted-foreground">Gestão de janelas de atendimento</small>
        </div>
      </div>
      <nav className="flex items-center gap-2">
        <Button asChild variant="ghost" size="sm">
          <Link to="/painel" activeProps={{ className: "bg-accent" }}>Calendário</Link>
        </Button>
        {data.role === "admin" && (
          <Button asChild variant="ghost" size="sm">
            <Link to="/usuarios" activeProps={{ className: "bg-accent" }}>Usuários</Link>
          </Button>
        )}
        {data.role === "admin" && (
          <Button asChild variant="ghost" size="sm">
            <Link to="/historico" activeProps={{ className: "bg-accent" }}>Histórico</Link>
          </Button>
        )}
        <span className="hidden text-xs text-muted-foreground sm:inline">
          {data.email}
          {data.role ? ` · ${ROLE_LABEL[data.role]}` : ""}
        </span>
        <Button variant="outline" size="sm" onClick={signOut}>Sair</Button>
      </nav>
    </header>
  );
}
