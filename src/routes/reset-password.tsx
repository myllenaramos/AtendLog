import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Nova senha | AtendLog" },
      { name: "description", content: "Crie uma nova senha para acessar o AtendLog" },
      { property: "og:title", content: "Nova senha | AtendLog" },
      { property: "og:description", content: "Crie uma nova senha para acessar o AtendLog" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (pw !== pw2) return setError("As senhas não conferem.");
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return setError(error.message.includes("weak") ? "Senha muito fraca ou comum." : "Link inválido ou expirado. Peça um novo.");
    navigate({ to: "/painel", replace: true });
  }

  return (
    <div className="grid min-h-screen place-items-center bg-background p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-5 rounded-2xl border border-border bg-card p-7 shadow-sm">
        <h1 className="text-lg font-semibold">Criar nova senha</h1>
        <div className="space-y-1.5"><Label htmlFor="p1">Nova senha</Label><Input id="p1" type="password" required minLength={6} value={pw} onChange={(e) => setPw(e.target.value)} /></div>
        <div className="space-y-1.5"><Label htmlFor="p2">Confirmar senha</Label><Input id="p2" type="password" required minLength={6} value={pw2} onChange={(e) => setPw2(e.target.value)} /></div>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <Button type="submit" className="w-full" disabled={busy}>{busy ? "Salvando..." : "Salvar senha"}</Button>
      </form>
    </div>
  );
}
