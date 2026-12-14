import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { StudioBrand } from "@/components/studio-brand";
import { supabase } from "@/lib/supabase";
import { StudioDashboard } from "./studio-dashboard";

type Account = { id: string; login: string; admin: boolean; suspended: boolean; lastLogin: string | null };
type ListResult = { accounts: Account[]; nextPage: number | null };

async function adminRequest<T>(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke<T>("studio-admin", { body });
  if (error) {
    const response = error.context;
    const result = response instanceof Response ? await response.json().catch(() => null) : null;
    throw new Error(result?.error ?? "Não foi possível concluir a operação.");
  }
  return data as T;
}

export function StudioAdmin({ onSignOut }: { onSignOut: () => void }) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [selected, setSelected] = useState<Account>();
  const [reset, setReset] = useState<Account>();
  const [page, setPage] = useState(1);
  const [nextPage, setNextPage] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  const load = useCallback(async () => {
    const result = await adminRequest<ListResult>({ action: "list", page });
    setAccounts(result.accounts);
    setNextPage(result.nextPage);
  }, [page]);

  useEffect(() => {
    void load().catch((failure: Error) => setError(failure.message));
  }, [load]);

  const update = async (body: Record<string, unknown>, message: string) => {
    setSaving(true);
    setError("");
    setFeedback("");
    try {
      const result = await adminRequest<{ warning?: string }>(body);
      setFeedback(result.warning ?? message);
      void load().catch((failure: Error) => setError(failure.message));
      return true;
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Não foi possível atualizar a conta.");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const createAccount = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    if (await update({ action: "create", username: fields.get("username"), password: fields.get("password") }, "Conta criada.")) form.reset();
  };

  const resetAccountPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!reset) return;
    const form = new FormData(event.currentTarget);
    if (await update({ action: "reset", id: reset.id, password: form.get("password") }, "Senha redefinida.")) setReset(undefined);
  };

  if (selected) return <StudioDashboard ownerId={selected.id} userEmail={selected.login} onSignOut={() => setSelected(undefined)} />;

  return <main className="auth-shell"><section className="setup-card">
    <StudioBrand />
    <div className="auth-heading"><h1>Painel administrativo</h1><p>Contas profissionais do Studio em Dia.</p></div>
    <Button variant="outline" onClick={onSignOut}>Sair</Button>
    {error && <p className="auth-error" role="alert">{error}</p>}
    {feedback && <p className="auth-success" role="status">{feedback}</p>}
    <form className="auth-form" onSubmit={createAccount}>
      <h2>Nova conta profissional</h2>
      <label htmlFor="new-username">Usuário</label>
      <input id="new-username" name="username" required minLength={3} maxLength={40} autoCapitalize="none" />
      <label htmlFor="new-password">Senha</label>
      <input id="new-password" name="password" required type="password" minLength={14} maxLength={72} autoComplete="new-password" />
      <Button type="submit" disabled={saving}>Criar conta</Button>
    </form>
    <h2>Contas</h2>
    <ul className="data-list">{accounts.map((account) => <li key={account.id} className="backup-box">
      <div><strong>{account.login}</strong>
        <span>{account.admin ? "Administrador" : account.suspended ? "Suspensa" : "Ativa"}</span>
        <span>{account.lastLogin ? `Último acesso em ${new Date(account.lastLogin).toLocaleString("pt-BR")}` : "Sem acesso registrado"}</span>
      </div>
      {!account.admin && <div>
        <Button size="sm" variant="outline" onClick={() => setSelected(account)}>Gerenciar studio</Button>
        <Button size="sm" variant="outline" onClick={() => setReset(account)}>Redefinir senha</Button>
        <Button size="sm" variant="outline" disabled={saving} onClick={() => {
          const action = account.suspended ? "reactivate" : "suspend";
          if (action === "suspend" && !window.confirm(`Suspender o acesso de ${account.login}?`)) return;
          void update({ action, id: account.id }, account.suspended ? "Conta reativada." : "Conta suspensa.");
        }}>{account.suspended ? "Reativar" : "Suspender"}</Button>
      </div>}
    </li>)}</ul>
    {page > 1 && <Button variant="outline" onClick={() => setPage(page - 1)}>Página anterior</Button>}
    {nextPage && <Button variant="outline" onClick={() => setPage(nextPage)}>Próxima página</Button>}
    {reset && <form className="auth-form" onSubmit={resetAccountPassword}>
      <label htmlFor="reset-account-password">Nova senha de {reset.login}</label>
      <input id="reset-account-password" name="password" type="password" required minLength={14} maxLength={72} autoComplete="new-password" />
      <Button type="submit" disabled={saving}>Salvar nova senha</Button>
      <Button type="button" variant="outline" onClick={() => setReset(undefined)}>Cancelar</Button>
    </form>}
  </section></main>;
}
