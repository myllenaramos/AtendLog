import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type Role = "admin" | "viewer" | "transporter";
const ROLES: Role[] = ["admin", "viewer", "transporter"];

async function assertAdmin(ctx: { supabase: any; userId: string }) {
  const { data } = await ctx.supabase.rpc("has_role", { _user_id: ctx.userId, _role: "admin" });
  if (!data) throw new Error("Apenas administradores podem gerenciar usuários.");
}

async function audit(admin: any, ctx: { userId: string; claims?: any }, action: string, details: string) {
  await admin.from("audit_logs").insert({ user_id: ctx.userId, user_email: ctx.claims?.email ?? null, action, details });
}

async function assertNotLastAdmin(admin: any, userId: string) {
  const { data } = await admin.from("user_roles").select("user_id").eq("role", "admin");
  const ids = (data ?? []).map((r: { user_id: string }) => r.user_id);
  if (ids.includes(userId) && ids.length <= 1) throw new Error("É preciso manter pelo menos um administrador.");
}

export const listUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
    if (error) throw new Error(error.message);
    const { data: roles } = await supabaseAdmin.from("user_roles").select("user_id,role");
    const map = new Map((roles ?? []).map((r) => [r.user_id, r.role as Role]));
    return data.users.map((u) => ({
      id: u.id,
      email: u.email ?? "",
      name: (u.user_metadata?.["name"] as string | undefined) ?? "",
      role: map.get(u.id) ?? null,
      createdAt: u.created_at,
      lastSignIn: u.last_sign_in_at ?? null,
    }));
  });

export const createUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { email: string; password: string; name: string; role: Role }) => {
    if (!/^\S+@\S+\.\S+$/.test(d.email)) throw new Error("E-mail inválido.");
    if (!d.password || d.password.length < 6) throw new Error("A senha deve ter pelo menos 6 caracteres.");
    if (!ROLES.includes(d.role)) throw new Error("Perfil inválido.");
    return { email: d.email.trim().toLowerCase(), password: d.password, name: (d.name ?? "").trim().slice(0, 100), role: d.role };
  })
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { name: data.name },
      app_metadata: { created_by_admin: true },
    });
    if (error) throw new Error(error.message.includes("already") ? "Já existe um usuário com este e-mail." : error.message.includes("weak") ? "Senha muito fraca ou comum. Escolha outra senha." : error.message);
    const { error: e2 } = await supabaseAdmin.from("user_roles").insert({ user_id: created.user.id, role: data.role });
    if (e2) throw new Error(e2.message);
    await audit(supabaseAdmin, context, "Usuário criado", `${data.email} (${data.role})`);
    return { ok: true };
  });

export const updateUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { userId: string; role: Role; password?: string }) => {
    if (!ROLES.includes(d.role)) throw new Error("Perfil inválido.");
    if (d.password && d.password.length < 6) throw new Error("A senha deve ter pelo menos 6 caracteres.");
    return d;
  })
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (data.role !== "admin") await assertNotLastAdmin(supabaseAdmin, data.userId);
    const { error } = await supabaseAdmin.from("user_roles").upsert({ user_id: data.userId, role: data.role }, { onConflict: "user_id" });
    if (error) throw new Error(error.message);
    if (data.password) {
      const { error: e2 } = await supabaseAdmin.auth.admin.updateUserById(data.userId, { password: data.password });
      if (e2) throw new Error(e2.message);
    }
    const { data: u } = await supabaseAdmin.auth.admin.getUserById(data.userId);
    await audit(supabaseAdmin, context, data.password ? "Usuário alterado (com nova senha)" : "Usuário alterado", `${u?.user?.email ?? data.userId} → ${data.role}`);
    return { ok: true };
  });

export const deleteUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { userId: string }) => d)
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await assertNotLastAdmin(supabaseAdmin, data.userId);
    const { data: u } = await supabaseAdmin.auth.admin.getUserById(data.userId);
    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.userId);
    if (error) throw new Error(error.message);
    await audit(supabaseAdmin, context, "Usuário excluído", u?.user?.email ?? data.userId);
    return { ok: true };
  });
