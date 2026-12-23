import { expect, it, vi } from "vitest";
import type { Session } from "@supabase/supabase-js";
import { createAccountStore, activateSavedAccount } from "../src/accounts";
const session = (id: string, refresh = `refresh-${id}`) =>
  ({
    user: { id, email: `${id}@example.test` },
    access_token: `access-${id}`,
    refresh_token: refresh,
  }) as Session;
function fixture() {
  const data = new Map<string, string>();
  const changed = vi.fn();
  const storage = {
    getItem: (k: string) => data.get(k) || null,
    setItem: (k: string, v: string) => {
      data.set(k, v);
    },
    removeItem: (k: string) => {
      data.delete(k);
    },
  };
  return {
    store: createAccountStore(storage, "accounts", changed),
    data,
    changed,
  };
}
it("persists separate sessions and rotated tokens without passwords or user metadata", () => {
  const { store, data } = fixture();
  store.remember({
    ...session("admin"),
    user: {
      ...session("admin").user,
      user_metadata: { password: "never-store" },
    },
  });
  store.remember(session("seller"));
  store.remember(session("admin", "rotated"));
  expect(store.list()).toHaveLength(2);
  expect(store.list()[0].refresh_token).toBe("rotated");
  expect(data.get("accounts")).toContain("access_token");
  expect(data.get("accounts")).toContain("refresh_token");
  expect(data.get("accounts")).toContain("rotated");
  expect(data.get("accounts")).not.toContain("password");
  expect(data.get("accounts")).not.toContain("never-store");
});
it("forgets one account without removing another", () => {
  const { store } = fixture();
  store.remember(session("admin"));
  store.remember(session("seller"));
  store.forget("seller");
  expect(store.list().map((a) => a.id)).toEqual(["admin"]);
});
it("handles damaged storage and strips unknown saved fields", () => {
  const { store, data } = fixture();
  data.set("accounts", "broken");
  expect(store.list()).toEqual([]);
  data.set(
    "accounts",
    JSON.stringify([
      {
        id: "admin",
        email: "a@example.test",
        password: "secret",
        access_token: "a",
        refresh_token: "r",
      },
      null,
      {},
    ]),
  );
  expect(store.list()).toEqual([
    {
      id: "admin",
      email: "a@example.test",
    },
  ]);
});
it("validates and refreshes the selected account before activating it", async () => {
  const { store } = fixture();
  store.remember(session("admin"));
  store.remember(session("seller"));
  const activate = vi.fn(async () => {});
  const resolve = vi.fn(async () => session("admin", "new-refresh"));
  await activateSavedAccount("admin", store, resolve, activate);
  expect(resolve).toHaveBeenCalledWith({
    access_token: "access-admin",
    refresh_token: "refresh-admin",
  });
  expect(activate).toHaveBeenCalledWith(session("admin", "new-refresh"));
  expect(store.list().find((a) => a.id === "admin")?.refresh_token).toBe(
    "new-refresh",
  );
  expect(store.list().find((a) => a.id === "seller")?.refresh_token).toBe(
    "refresh-seller",
  );
});
it("expired saved login requests sign-in without replacing the current session", async () => {
  const { store } = fixture();
  store.remember(session("admin"));
  const activate = vi.fn();
  await expect(
    activateSavedAccount(
      "admin",
      store,
      async () => {
        throw Object.assign(new Error("Login expired"), { status: 400 });
      },
      activate,
    ),
  ).rejects.toThrow("expired");
  expect(activate).not.toHaveBeenCalled();
  expect(store.list()).toEqual([{ id: "admin", email: "admin@example.test" }]);
});
it("temporary network errors preserve saved sessions and do not switch accounts", async () => {
  const { store } = fixture();
  store.remember(session("admin"));
  const activate = vi.fn();
  await expect(
    activateSavedAccount(
      "admin",
      store,
      async () => {
        throw new Error("Failed to fetch");
      },
      activate,
    ),
  ).rejects.toThrow("fetch");
  expect(activate).not.toHaveBeenCalled();
  expect(store.list()[0].refresh_token).toBe("refresh-admin");
});
it("rejects missing or mismatched accounts before activation", async () => {
  const { store } = fixture();
  const resolve = vi.fn(async () => session("seller")),
    activate = vi.fn();
  await expect(
    activateSavedAccount("absent", store, resolve, activate),
  ).rejects.toThrow("Sign in");
  expect(resolve).not.toHaveBeenCalled();
  store.remember(session("admin"));
  await expect(
    activateSavedAccount("admin", store, resolve, activate),
  ).rejects.toThrow("verified");
  expect(activate).not.toHaveBeenCalled();
});

it("page reloads retain every saved account session for automatic refresh on switching", () => {
  const data = new Map<string, string>();
  const storage = {
    getItem: (key: string) => data.get(key) || null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    removeItem: (key: string) => {
      data.delete(key);
    },
  };
  const original = createAccountStore(storage, "saved");
  original.remember(session("admin"));
  original.remember(session("seller"));
  const reloaded = createAccountStore(storage, "saved");
  expect(reloaded.list()).toEqual([
    {
      id: "seller",
      email: "seller@example.test",
      access_token: "access-seller",
      refresh_token: "refresh-seller",
    },
    {
      id: "admin",
      email: "admin@example.test",
      access_token: "access-admin",
      refresh_token: "refresh-admin",
    },
  ]);
  expect(original.list().every((a) => !!a.refresh_token)).toBe(true);
});
it("uses rotated credentials from another tab and respects removal or cleared browser storage",()=>{
 const {store,data}=fixture();store.remember(session('seller'));
 const another=createAccountStore({getItem:k=>data.get(k)||null,setItem:(k,v)=>{data.set(k,v);},removeItem:k=>{data.delete(k);}},'accounts');
 another.remember(session('seller','rotated-by-other-tab'));
 expect(store.list()[0].refresh_token).toBe('rotated-by-other-tab');
 another.forget('seller');expect(store.list()).toEqual([]);
 store.remember(session('admin'));data.clear();expect(store.list()).toEqual([]);
});
it("never retains a revoked session after recreating the store",()=>{
 const {store,data}=fixture();store.remember(session('seller'));store.requireSignIn('seller');
 const reloaded=createAccountStore({getItem:k=>data.get(k)||null,setItem:(k,v)=>{data.set(k,v);},removeItem:k=>{data.delete(k);}},'accounts');
 expect(reloaded.list()).toEqual([{id:'seller',email:'seller@example.test'}]);
});
