import { createFileRoute, redirect } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { AppHeader } from "@/components/AppHeader";
import { myRoleQuery, ROLE_LABEL, type AppRole } from "@/lib/role";
import { listUsers, createUser, updateUser, deleteUser } from "@/lib/users.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/usuarios")({
  head: () => ({
    meta: [
      { title: "Usuários | AtendLog" },
      { name: "description", content: "Cadastro de usuários e permissões do AtendLog" },
      { property: "og:title", content: "Usuários | AtendLog" },
      { property: "og:description", content: "Cadastro de usuários e permissões do AtendLog" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: async ({ context }) => {
    const me = await context.queryClient.ensureQueryData(myRoleQuery);
    if (me.role !== "admin") throw redirect({ to: "/painel" });
  },
  component: Usuarios,
});

const ROLE_HELP: Record<AppRole, string> = {
  admin: "Edita agendamentos, configurações e usuários",
  viewer: "Vê o calendário completo, sem editar",
  transporter: "Vê horários ocupados e cria agendamentos, sem editar depois",
};
const ROLES: AppRole[] = ["admin", "viewer", "transporter"];
const selectCls = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";

function Usuarios() {
  const qc = useQueryClient();
  const list = useServerFn(listUsers);
  const create = useServerFn(createUser);
  const update = useServerFn(updateUser);
  const remove = useServerFn(deleteUser);
  const users = useQuery({ queryKey: ["users"], queryFn: () => list() });
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "transporter" as AppRole });
  const [busy, setBusy] = useState(false);

  const refresh = () => qc.invalidateQueries({ queryKey: ["users"] });

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await create({ data: form });
      toast.success("Usuário cadastrado.");
      setForm({ name: "", email: "", password: "", role: form.role });
      refresh();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function onRole(userId: string, role: AppRole) {
    try {
      await update({ data: { userId, role } });
      toast.success("Perfil atualizado.");
      refresh();
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  async function onPassword(userId: string, email: string, role: AppRole) {
    const password = window.prompt(`Nova senha para ${email} (mín. 6 caracteres):`);
    if (!password) return;
    try {
      await update({ data: { userId, role, password } });
      toast.success("Senha alterada.");
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  async function onDelete(userId: string, email: string) {
    if (!window.confirm(`Excluir o acesso de ${email}?`)) return;
    try {
      await remove({ data: { userId } });
      toast.success("Usuário excluído.");
      refresh();
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="mx-auto max-w-6xl space-y-6 p-5">
        <div>
          <h1 className="text-2xl font-bold">Usuários</h1>
          <p className="mt-1 text-sm text-muted-foreground">Controle quem pode editar o sistema e quem só consulta o calendário.</p>
        </div>

        <form onSubmit={onCreate} className="grid gap-4 rounded-xl border border-border bg-card p-5 md:grid-cols-5">
          <div className="space-y-1.5"><Label>Nome</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ex.: Transportadora X" /></div>
          <div className="space-y-1.5"><Label>E-mail *</Label><Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          <div className="space-y-1.5"><Label>Senha *</Label><Input type="text" required minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div>
          <div className="space-y-1.5">
            <Label>Perfil *</Label>
            <select className={selectCls} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as AppRole })}>
              {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
            </select>
          </div>
          <div className="flex items-end"><Button type="submit" className="w-full" disabled={busy}>{busy ? "Salvando..." : "Cadastrar usuário"}</Button></div>
          <p className="text-xs text-muted-foreground md:col-span-5">{ROLE_LABEL[form.role]}: {ROLE_HELP[form.role]}. Envie o e-mail e a senha para a pessoa entrar pelo mesmo endereço do site.</p>
        </form>

        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
              <tr><th className="p-3">Nome</th><th className="p-3">E-mail</th><th className="p-3">Perfil</th><th className="p-3">Último acesso</th><th className="p-3 text-right">Ações</th></tr>
            </thead>
            <tbody>
              {users.isLoading && <tr><td colSpan={5} className="p-4 text-muted-foreground">Carregando...</td></tr>}
              {users.error && <tr><td colSpan={5} className="p-4 text-destructive">{(users.error as Error).message}</td></tr>}
              {users.data?.map((u) => (
                <tr key={u.id} className="border-t border-border">
                  <td className="p-3">{u.name || "—"}</td>
                  <td className="p-3">{u.email}</td>
                  <td className="p-3">
                    <select className={selectCls} value={u.role ?? ""} onChange={(e) => onRole(u.id, e.target.value as AppRole)}>
                      {!u.role && <option value="">Sem acesso</option>}
                      {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                    </select>
                  </td>
                  <td className="p-3 text-muted-foreground">{u.lastSignIn ? new Date(u.lastSignIn).toLocaleString("pt-BR") : "Nunca"}</td>
                  <td className="space-x-2 p-3 text-right whitespace-nowrap">
                    <Button size="sm" variant="outline" onClick={() => onPassword(u.id, u.email, u.role ?? "viewer")}>Trocar senha</Button>
                    <Button size="sm" variant="outline" className="text-destructive" onClick={() => onDelete(u.id, u.email)}>Excluir</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}
