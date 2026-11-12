import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type AppRole = "admin" | "viewer" | "transporter";

export const ROLE_LABEL: Record<AppRole, string> = {
  admin: "Administrador",
  viewer: "Visualizador",
  transporter: "Transportador",
};

export const myRoleQuery = queryOptions({
  queryKey: ["my-role"],
  queryFn: async () => {
    const [{ data: u }, { data: role, error }] = await Promise.all([
      supabase.auth.getUser(),
      supabase.rpc("my_role"),
    ]);
    if (error) throw error;
    return { email: u.user?.email ?? "", role: (role ?? null) as AppRole | null };
  },
});
