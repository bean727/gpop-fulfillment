import { createClient } from "@supabase/supabase-js";
import type { Session } from "@supabase/supabase-js";
import { db } from "./api";
import { activateSavedAccount, createAccountStore } from "./accounts";
const url = import.meta.env.VITE_SUPABASE_URL,
  key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const browserStorage = {
  getItem(key: string) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem(key: string, value: string) {
    try {
      localStorage.setItem(key, value);
    } catch {
      throw new Error("Allow browser storage to remember additional accounts.");
    }
  },
  removeItem(key: string) {
    localStorage.removeItem(key);
  },
};
export const accountStore = createAccountStore(
  browserStorage,
  `gpop:accounts:${url || "unconfigured"}`,
  () => window.dispatchEvent(new Event("gpop:accounts")),
);
const isolatedClient = () =>
  createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: `gpop-add-account-${crypto.randomUUID()}`,
    },
  });
async function activate(session: Session) {
  if (!db) throw new Error("Connect your workspace first.");
  const { error } = await db.auth.setSession({
    access_token: session.access_token,
    refresh_token: session.refresh_token,
  });
  if (error) throw error;
}
const switching = new Map<string, Promise<void>>();
export function switchAccount(id: string): Promise<void> {
  const previous = switching.get(id);
  if (previous) return previous;
  const perform = async () => {
    const client = isolatedClient();
    await activateSavedAccount(
      id,
      accountStore,
      async (tokens) => {
        const { data, error } = await client.auth.setSession(tokens);
        if (error) throw error;
        if (!data.session) throw new Error("Sign in to this account again.");
        return data.session;
      },
      activate,
    );
  };
  // Re-read the current rotated credentials inside the lock, including changes from other tabs.
  const task = Promise.resolve().then(async()=>{
    if(navigator.locks)await navigator.locks.request(`gpop:switch:${url}:${id}`,perform);
    else await perform();
  }).finally(()=>switching.delete(id));
  switching.set(id, task);
  return task;
}
export async function addAccount(email: string, password: string) {
  const { data, error } = await isolatedClient().auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw error;
  if (!data.session) throw new Error("Check your email to finish signing in.");
  accountStore.remember(data.session);
  await activate(data.session);
}
export async function signOutCurrentAccount() {
  if (!db) return;
  const { error } = await db.auth.signOut({ scope: "local" });
  if (error) throw error;
}
