import type { Session } from "@supabase/supabase-js";
export type SavedAccount = {
  id: string;
  email: string;
  access_token?: string;
  refresh_token?: string;
};
type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export function createAccountStore(
  storage: StorageLike,
  key: string,
  changed = () => {},
) {
  // Inactive credentials live only in this tab's memory, never in browser storage.
  const sessions = new Map<string, SavedAccount>();
  const list = (): SavedAccount[] => {
    let saved: SavedAccount[] = [];
    try {
      const value: unknown = JSON.parse(storage.getItem(key) || "[]");
      if (Array.isArray(value))
        saved = value
          .filter(
            (a): a is SavedAccount =>
              !!a && typeof a.id === "string" && typeof a.email === "string",
          )
          .map((a) => ({ id: a.id, email: a.email }));
    } catch {
      /* Account names are optional when browser storage is unavailable. */
    }
    const unique = new Map<string, SavedAccount>();
    for (const account of [...sessions.values()].reverse().concat(saved)) {
      if (!unique.has(account.id)) unique.set(account.id, account);
    }
    return [...unique.values()].slice(0, 10);
  };
  const write = (accounts: SavedAccount[]) => {
    // Persist labels only. Access tokens, refresh tokens and passwords never enter this store.
    try {
      storage.setItem(
        key,
        JSON.stringify(accounts.map(({ id, email }) => ({ id, email }))),
      );
    } catch {
      /* Switching still works in memory. */
    }
    changed();
  };
  return {
    list,
    remember(session: Session) {
      const account = {
        id: session.user.id,
        email: session.user.email || "Account",
        access_token: session.access_token,
        refresh_token: session.refresh_token,
      };
      sessions.delete(account.id);
      sessions.set(account.id, account);
      const accounts = list();
      for (const id of sessions.keys())
        if (!accounts.some((a) => a.id === id)) sessions.delete(id);
      write(accounts);
    },
    forget(id: string) {
      sessions.delete(id);
      write(list().filter((a) => a.id !== id));
    },
    requireSignIn(id: string) {
      const accounts = list().map((a) =>
        a.id === id ? { id: a.id, email: a.email } : a,
      );
      sessions.delete(id);
      write(accounts);
    },
  };
}

export type AccountStore = ReturnType<typeof createAccountStore>;
// Resolve in an isolated client first: failed/expired sessions cannot sign out the active account.
export async function activateSavedAccount(
  id: string,
  store: AccountStore,
  resolve: (tokens: {
    access_token: string;
    refresh_token: string;
  }) => Promise<Session>,
  activate: (session: Session) => Promise<void>,
) {
  const account = store.list().find((a) => a.id === id);
  if (!account?.access_token || !account.refresh_token)
    throw new Error("Sign in to this account again.");
  let session: Session;
  try {
    session = await resolve({
      access_token: account.access_token,
      refresh_token: account.refresh_token,
    });
  } catch (error) {
    const status = (error as { status?: number })?.status;
    if (status === 400 || status === 401 || status === 403)
      store.requireSignIn(id);
    throw error;
  }
  if (session.user.id !== id)
    throw new Error("The saved account could not be verified. Sign in again.");
  store.remember(session);
  await activate(session);
}
