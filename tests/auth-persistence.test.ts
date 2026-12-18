import { expect, it } from "vitest";
import { createAuthPersistence } from "../src/authPersistence";
function store() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v);
    },
    removeItem: (k: string) => {
      data.delete(k);
    },
  };
}
it("keeps the existing persistent session by default and moves it to tab storage when unchecked", () => {
  const local = store(),
    tab = store();
  local.setItem("auth", "token");
  const auth = createAuthPersistence(local, tab, "auth");
  expect(auth.remembered()).toBe(true);
  expect(auth.storage.getItem("auth")).toBe("token");
  auth.choose(false);
  expect(local.getItem("auth")).toBeNull();
  expect(tab.getItem("auth")).toBe("token");
  auth.storage.setItem("auth", "refreshed");
  expect(local.getItem("auth")).toBeNull();
  const reopenedTab = createAuthPersistence(local, store(), "auth");
  expect(reopenedTab.storage.getItem("auth")).toBeNull();
  expect(
    createAuthPersistence(local, tab, "auth").storage.getItem("auth"),
  ).toBe("refreshed");
});
it("persists refreshed sessions when checked and removes both storage copies when signing out", () => {
  const local = store(),
    tab = store(),
    auth = createAuthPersistence(local, tab, "auth");
  auth.choose(false);
  auth.storage.setItem("auth", "temporary");
  auth.choose(true);
  expect(local.getItem("auth")).toBe("temporary");
  expect(tab.getItem("auth")).toBeNull();
  auth.storage.setItem("auth", "refreshed");
  expect(
    createAuthPersistence(local, store(), "auth").storage.getItem("auth"),
  ).toBe("refreshed");
  auth.storage.removeItem("auth");
  expect(local.getItem("auth")).toBeNull();
  expect(tab.getItem("auth")).toBeNull();
});
