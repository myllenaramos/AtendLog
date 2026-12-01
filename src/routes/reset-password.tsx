import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// Capture the recovery intent before Auth consumes and clears the URL fragment.
const recoveryLinkAtLoad = typeof window !== "undefined" &&
  new URLSearchParams(window.location.hash.slice(1)).get("type") === "recovery";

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

export function ResetPassword() {
  const navigate = useNavigate();
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [checking, setChecking] = useState(true);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.hash.slice(1));
    const recoveryLink = recoveryLinkAtLoad || params.get("type") === "recovery";
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === "PASSWORD_RECOVERY" && session) {
        setReady(true);
        setChecking(false);
        setError("");
      }
      if (event === "SIGNED_OUT") setReady(false);
    });
    supabase.auth.getUser().then(({ data, error }) => {
      if (!active) return;
      if (recoveryLink && data.user && !error) setReady(true);
      setChecking(false);
    }).catch(() => {
      if (active) setChecking(false);
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!ready) return setError("Link inválido ou expirado. Peça um novo em Esqueci minha senha.");
    if (pw !== pw2) return setError("As senhas não conferem.");
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: pw });
      if (error) return setError(error.message.includes("weak") ? "Senha muito fraca ou comum." : "Não foi possível salvar a senha. O link pode ter expirado; peça um novo.");
      await supabase.auth.signOut();
      setPw("");
      setPw2("");
      setSaved(true);
    } catch {
      setError("Não foi possível salvar a senha. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen place-items-center bg-background p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-5 rounded-2xl border border-border bg-card p-7 shadow-sm">
        <h1 className="text-lg font-semibold">Criar nova senha</h1>
        {checking ? <p className="text-sm text-muted-foreground">Validando seu link...</p> : saved ? <>
          <p className="text-sm text-primary">Senha alterada. Entre com sua nova senha.</p>
          <Button type="button" className="w-full" onClick={() => navigate({ to: "/auth", replace: true })}>Voltar para o login</Button>
        </> : !ready ? <>
          <p className="text-sm text-destructive">Link inválido ou expirado. Peça um novo em “Esqueci minha senha”.</p>
          <Button type="button" className="w-full" onClick={() => navigate({ to: "/auth", replace: true })}>Voltar para o login</Button>
        </> : <>
        <div className="space-y-1.5"><Label htmlFor="p1">Nova senha</Label><Input id="p1" type="password" required minLength={6} value={pw} onChange={(e) => setPw(e.target.value)} /></div>
        <div className="space-y-1.5"><Label htmlFor="p2">Confirmar senha</Label><Input id="p2" type="password" required minLength={6} value={pw2} onChange={(e) => setPw2(e.target.value)} /></div>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <Button type="submit" className="w-full" disabled={busy}>{busy ? "Salvando..." : "Salvar senha"}</Button>
        </>}
      </form>
    </div>
  );
}
