import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(), clear: vi.fn(), getUser: vi.fn(),
  signInWithPassword: vi.fn(), signInWithOtp: vi.fn(), signOut: vi.fn(),
  resetPasswordForEmail: vi.fn(), updateUser: vi.fn(), insert: vi.fn(),
  onAuthStateChange: vi.fn(), rpc: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => options,
  useNavigate: () => mocks.navigate,
}));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({ clear: mocks.clear }) }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: mocks,
    rpc: mocks.rpc,
    from: () => ({ insert: mocks.insert }),
  },
}));

import { AuthPage } from "@/routes/auth";
import { ResetPassword } from "@/routes/reset-password";

beforeEach(() => {
  vi.resetAllMocks();
  window.history.replaceState({}, "", "/");
  mocks.getUser.mockResolvedValue({ data: { user: null }, error: null });
  mocks.rpc.mockResolvedValue({ data: true });
  mocks.signInWithPassword.mockResolvedValue({ error: null });
  mocks.resetPasswordForEmail.mockResolvedValue({ error: null });
  mocks.updateUser.mockResolvedValue({ error: null });
  mocks.signOut.mockResolvedValue({ error: null });
  mocks.insert.mockResolvedValue({ error: null });
  mocks.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
});
afterEach(cleanup);

describe("Password login and recovery", () => {
  it("signs in using email and password without sending a verification code", async () => {
    render(<AuthPage />);
    await waitFor(() => expect(mocks.getUser).toHaveBeenCalled());
    mocks.getUser.mockResolvedValue({ data: { user: { id: "test-user", email: "teste@example.com" } } });
    fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "teste@example.com" } });
    fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "Test-password-123" } });
    fireEvent.click(screen.getByRole("button", { name: /^Entrar$/ }));
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: "/painel", replace: true }));
    expect(mocks.signInWithPassword).toHaveBeenCalledWith({ email: "teste@example.com", password: "Test-password-123" });
    expect(mocks.signInWithOtp).not.toHaveBeenCalled();
    expect(mocks.signOut).not.toHaveBeenCalled();
    expect(mocks.insert).toHaveBeenCalledWith({ user_id: "test-user", user_email: "teste@example.com", action: "Login" });
  });

  it("requests a password-reset link targeting the public reset page", async () => {
    render(<AuthPage />);
    fireEvent.click(screen.getByRole("button", { name: "Esqueci minha senha" }));
    fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "teste@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar link" }));
    await waitFor(() => expect(mocks.resetPasswordForEmail).toHaveBeenCalledWith("teste@example.com", { redirectTo: `${window.location.origin}/reset-password` }));
    expect(mocks.signInWithOtp).not.toHaveBeenCalled();
  });

  it("updates the password from a validated recovery link and ends the recovery session", async () => {
    window.history.replaceState({}, "", "/reset-password#type=recovery");
    mocks.getUser.mockResolvedValue({ data: { user: { id: "test-user" } }, error: null });
    render(<ResetPassword />);
    fireEvent.change(await screen.findByLabelText("Nova senha"), { target: { value: "New-password-123" } });
    fireEvent.change(screen.getByLabelText("Confirmar senha"), { target: { value: "New-password-123" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar senha" }));
    await waitFor(() => expect(mocks.signOut).toHaveBeenCalledOnce());
    expect(mocks.updateUser).toHaveBeenCalledWith({ password: "New-password-123" });
    expect(mocks.navigate).not.toHaveBeenCalledWith({ to: "/painel", replace: true });
  });

  it("does not allow a normal signed-in session to submit a recovery password", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: { id: "test-user" } }, error: null });
    render(<ResetPassword />);
    await screen.findByRole("button", { name: "Voltar para o login" });
    fireEvent.submit(screen.getByRole("heading", { name: "Criar nova senha" }).closest("form") ?? document.body);
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  it("does not accept a recovery link without a valid user", async () => {
    window.history.replaceState({}, "", "/reset-password#type=recovery");
    render(<ResetPassword />);
    await screen.findByRole("button", { name: "Voltar para o login" });
    fireEvent.submit(screen.getByRole("heading", { name: "Criar nova senha" }).closest("form") ?? document.body);
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });
});