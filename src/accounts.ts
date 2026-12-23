import type { Session } from "@supabase/supabase-js";
export type SavedAccount = {
  id: string;
  email: string;
  access_token?: string;
  refresh_token?: string;
};
type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const shortString = (value: unknown, max: number): value is string =>
  typeof value === "string" && value.length > 0 && value.length <= max;
export function createAccountStore(
  storage: StorageLike,
  key: string,
  changed = () => {},
) {
  // Only Supabase session credentials are remembered, never passwords or user metadata.
  // Version 1 contained names only; those accounts need one sign-in to gain a session.
  let fallback: SavedAccount[] = [];
  let storageFailed=false;
  const list = (): SavedAccount[] => {
    try {
      const raw: unknown = JSON.parse(storage.getItem(key) || "null");
      if (raw === null) return storageFailed ? fallback.map((account) => ({ ...account })) : [];
      const versioned =
        !!raw &&
        typeof raw === "object" &&
        !Array.isArray(raw) &&
        "version" in raw &&
        raw.version === 2 &&
        "accounts" in raw;
      const values = versioned ? (raw as { accounts: unknown }).accounts : raw;
      if (!Array.isArray(values)) return [];
      const accounts: SavedAccount[] = [];
      for (const item of values) {
        if (
          !item ||
          typeof item !== "object" ||
          !shortString(item.id, 128) ||
          !shortString(item.email, 320) ||
          accounts.some((account) => account.id === item.id)
        )
          continue;
        const account: SavedAccount = { id: item.id, email: item.email };
        if (
          versioned &&
          shortString(item.access_token, 32768) &&
          shortString(item.refresh_token, 8192)
        ) {
          account.access_token = item.access_token;
          account.refresh_token = item.refresh_token;
        }
        accounts.push(account);
        if (accounts.length === 10) break;
      }
      return accounts;
    } catch {
      return fallback.map((account) => ({ ...account }));
    }
  };
  const write = (accounts: SavedAccount[]) => {
    fallback = accounts.map(({ id, email, access_token, refresh_token }) => ({
      id,
      email,
      ...(access_token && refresh_token ? { access_token, refresh_token } : {}),
    }));
    try {
      storage.setItem(key, JSON.stringify({ version: 2, accounts: fallback }));
      storageFailed=false;
    } catch {
      storageFailed=true; /* Keep sessions for this visit if browser storage is unavailable. */
    }
    changed();
  };
  return {
    list,
    remember(session: Session) {
      const account: SavedAccount = {
        id: session.user.id,
        email: session.user.email || "Account",
        access_token: session.access_token,
        refresh_token: session.refresh_token,
      };
      write(
        [account, ...list().filter((saved) => saved.id !== account.id)].slice(
          0,
          10,
        ),
      );
    },
    forget(id: string) {
      write(list().filter((account) => account.id !== id));
    },
    requireSignIn(id: string) {
      write(
        list().map((account) =>
          account.id === id
            ? { id: account.id, email: account.email }
            : account,
        ),
      );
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
