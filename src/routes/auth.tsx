import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Entrar | AtendLog" },
      { name: "description", content: "Acesse o AtendLog para consultar e gerenciar janelas de atendimento" },
      { property: "og:title", content: "Entrar | AtendLog" },
      { property: "og:description", content: "Acesse o AtendLog para consultar e gerenciar janelas de atendimento" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"credentials" | "code">("credentials");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);
  const [firstSetup, setFirstSetup] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [newPw, setNewPw] = useState("");

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) navigate({ to: "/painel", replace: true });
    });
    supabase.rpc("has_any_admin").then(({ data }) => setFirstSetup(data === false));
  }, [navigate]);

  async function sendCode(target: string) {
    const { error } = await supabase.auth.signInWithOtp({
      email: target,
      options: { shouldCreateUser: false },
    });
    if (error) throw new Error("Não foi possível enviar o código. Tente novamente em instantes.");
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setInfo("");
    setBusy(true);
    try {
      if (forgot) {
        await sendCode(email).catch(() => {});
        setStep("code");
        setInfo(`Se o e-mail estiver cadastrado, enviamos um código de 6 dígitos para ${email}. Digite-o abaixo junto com a nova senha.`);
        return;
      }
      if (firstSetup) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        if (!data.session) {
          setInfo("Conta de administrador criada. Confirme pelo link enviado ao seu e-mail e depois entre.");
          setFirstSetup(false);
          return;
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw new Error("E-mail ou senha incorretos.");
        // Senha correta: encerra a sessão provisória e exige o código enviado por e-mail.
        await supabase.auth.signOut();
        await sendCode(email);
        setStep("code");
        setInfo(`Enviamos um código de 6 dígitos para ${email}. Ele vale por alguns minutos.`);
        return;
      }
      qc.clear();
      navigate({ to: "/painel", replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function submitCode(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const { error } = await supabase.auth.verifyOtp({ email, token: code.trim(), type: "email" });
      if (error) throw new Error("Código inválido ou expirado. Confira o e-mail e tente novamente.");
      if (forgot) {
        const { error: pe } = await supabase.auth.updateUser({ password: newPw });
        if (pe) throw new Error(pe.message.includes("weak") ? "Senha muito fraca ou comum." : "Não foi possível salvar a nova senha.");
      }
      const { data: u } = await supabase.auth.getUser();
      if (u.user) await supabase.from("audit_logs").insert({ user_id: u.user.id, user_email: u.user.email ?? null, action: forgot ? "Senha redefinida" : "Login" });
      qc.clear();
      navigate({ to: "/painel", replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    setError("");
    setInfo("");
    setBusy(true);
    try {
      await sendCode(email);
      setInfo("Novo código enviado. Verifique sua caixa de entrada e o spam.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (step === "code") {
    return (
      <div className="grid min-h-screen place-items-center bg-background p-4">
        <form onSubmit={submitCode} className="w-full max-w-sm space-y-5 rounded-2xl border border-border bg-card p-7 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-primary text-xl text-primary-foreground">▦</div>
            <div>
              <b className="text-xl">Atend<span className="text-primary">Log</span></b>
              <small className="block text-xs text-muted-foreground">Gestão de janelas de atendimento</small>
            </div>
          </div>
          <div>
            <h1 className="text-lg font-semibold">Verificação de segurança</h1>
            <p className="text-sm text-muted-foreground">Digite o código de 6 dígitos que enviamos para <b>{email}</b>.</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="code">Código de verificação</Label>
            <Input
              id="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              minLength={6}
              maxLength={6}
              placeholder="000000"
              className="text-center text-lg tracking-[0.5em]"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            />
          </div>
          {forgot && (
            <div className="space-y-1.5"><Label htmlFor="newpw">Nova senha</Label><Input id="newpw" type="password" required minLength={6} value={newPw} onChange={(e) => setNewPw(e.target.value)} /></div>
          )}
          {error && <p className="text-sm text-destructive">{error}</p>}
          {info && <p className="text-sm text-primary">{info}</p>}
          <Button type="submit" className="w-full" disabled={busy || code.length !== 6 || (forgot && newPw.length < 6)}>{busy ? "Aguarde..." : "Confirmar e entrar"}</Button>
          <button type="button" className="w-full text-sm text-primary hover:underline disabled:opacity-50" disabled={busy} onClick={resend}>
            Reenviar código
          </button>
          <button type="button" className="w-full text-sm text-muted-foreground hover:underline" onClick={() => { setStep("credentials"); setCode(""); setError(""); setInfo(""); }}>
            Voltar para o login
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="grid min-h-screen place-items-center bg-background p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-5 rounded-2xl border border-border bg-card p-7 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-xl bg-primary text-xl text-primary-foreground">▦</div>
          <div>
            <b className="text-xl">Atend<span className="text-primary">Log</span></b>
            <small className="block text-xs text-muted-foreground">Gestão de janelas de atendimento</small>
          </div>
        </div>
        <div>
          <h1 className="text-lg font-semibold">{forgot ? "Esqueci minha senha" : firstSetup ? "Criar administrador" : "Entrar"}</h1>
          <p className="text-sm text-muted-foreground">
            {forgot ? "Informe seu e-mail para receber um código de redefinição." : firstSetup ? "Primeiro acesso: esta conta poderá cadastrar os demais usuários." : "Use o e-mail e a senha fornecidos pelo administrador."}
          </p>
        </div>
        <div className="space-y-1.5"><Label htmlFor="email">E-mail</Label><Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        {!forgot && <div className="space-y-1.5"><Label htmlFor="pw">Senha</Label><Input id="pw" type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} /></div>}
        {error && <p className="text-sm text-destructive">{error}</p>}
        {info && <p className="text-sm text-primary">{info}</p>}
        <Button type="submit" className="w-full" disabled={busy}>{busy ? "Aguarde..." : forgot ? "Enviar código" : firstSetup ? "Criar conta" : "Entrar"}</Button>
        {!firstSetup && (
          <button type="button" className="w-full text-sm text-primary hover:underline" onClick={() => { setForgot(!forgot); setError(""); setInfo(""); }}>
            {forgot ? "Voltar para o login" : "Esqueci minha senha"}
          </button>
        )}
      </form>
    </div>
  );
}
