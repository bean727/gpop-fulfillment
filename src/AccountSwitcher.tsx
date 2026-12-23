import { useEffect, useState } from "react";
import { Check, Plus, UserRound, X } from "lucide-react";
import { accountStore, addAccount, switchAccount } from "./accountAuth";

export default function AccountSwitcher({
  currentId,
  signInPage = false,
  onSignInAgain,
}: {
  currentId?: string;
  signInPage?: boolean;
  onSignInAgain?: (email: string) => void;
}) {
  const [accounts, setAccounts] = useState(() => accountStore.list());
  const [adding, setAdding] = useState(false),
    [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    const refresh = () => setAccounts(accountStore.list());
    window.addEventListener("gpop:accounts", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("gpop:accounts", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  if (signInPage && !accounts.length) return null;
  const choose = async (id: string) => {
    if (busy || id === currentId) return;
    const account = accountStore.list().find((a) => a.id === id);
    if (!account?.refresh_token) {
      if (signInPage) onSignInAgain?.(account?.email || "");
      else {
        setEmail(account?.email || "");
        setAdding(true);
      }
      return;
    }
    setBusy(true);
    setError("");
    try {
      await switchAccount(id);
    } catch (e) {
      setError((e as Error).message);
      if (!accountStore.list().find((a) => a.id === id)?.refresh_token) {
        if (signInPage) onSignInAgain?.(account?.email || "");
        else {
          setEmail(account?.email || "");
          setAdding(true);
        }
      }
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="account-switcher" aria-label="Saved accounts">
      <p className="muted">Your saved accounts stay signed in on this device.</p>
      <div className="saved-accounts">
        {accounts.map((account) => (
          <div className="saved-account" key={account.id}>
            <button
              type="button"
              className="secondary account-choice"
              disabled={busy || account.id === currentId}
              onClick={() => void choose(account.id)}
            >
              <UserRound size={20} />
              <span>
                <strong>{account.email}</strong>
                <small>
                  {account.id === currentId
                    ? "Current account"
                    : account.refresh_token
                      ? "Switch to this account"
                      : "Sign in again"}
                </small>
              </span>
              {account.id === currentId && <Check size={18} />}
            </button>
            {account.id !== currentId && (
              <button
                type="button"
                className="secondary"
                aria-label={`Remove ${account.email} from this browser`}
                title="Remove saved account"
                disabled={busy}
                onClick={() => accountStore.forget(account.id)}
              >
                <X size={17} />
              </button>
            )}
          </div>
        ))}
      </div>
      {!signInPage && !adding && (
        <button
          type="button"
          className="secondary full"
          disabled={busy}
          onClick={() => {
            setAdding(true);
            setEmail("");
            setError("");
          }}
        >
          <Plus size={17} />
          Add another account
        </button>
      )}
      {adding && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            setBusy(true);
            setError("");
            const form = e.currentTarget;
            const password = String(new FormData(form).get("password") || "");
            try {
              await addAccount(email, password);
              form.reset();
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <h3>Sign in to another account</h3>
          <label className="field">
            <span>Email address</span>
            <input
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              disabled={busy}
            />
          </label>
          <label className="field">
            <span>Password</span>
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
              disabled={busy}
            />
          </label>
          <button className="primary full" disabled={busy}>
            {busy ? "Switching…" : "Sign in and switch"}
          </button>
        </form>
      )}
      {busy && <p role="status">Switching accounts…</p>}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {!signInPage && (
        <p className="muted">
          Saved sessions refresh automatically when you switch. Passwords are not saved.
          Accounts previously saved by name only need one sign-in after this update.
        </p>
      )}
    </section>
  );
}
