type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export function createAuthPersistence(
  local: Store,
  tab: Store,
  authKey: string,
) {
  const preference = "gpop:keep-signed-in";
  const remembered = () => local.getItem(preference) !== "false";
  const active = () => (remembered() ? local : tab);
  return {
    remembered,
    storage: {
      getItem: (key: string) => active().getItem(key),
      setItem: (key: string, value: string) => active().setItem(key, value),
      removeItem: (key: string) => {
        local.removeItem(key);
        tab.removeItem(key);
      },
    },
    choose(remember: boolean) {
      const previous = active();
      const values = [authKey, authKey + "-code-verifier"].map(
        (key) => [key, previous.getItem(key)] as const,
      );
      local.setItem(preference, String(remember));
      const destination = active(),
        other = remember ? tab : local;
      for (const [key, value] of values) {
        if (value !== null) destination.setItem(key, value);
        other.removeItem(key);
      }
    },
  };
}
export function browserStore(kind: "localStorage" | "sessionStorage"): Store {
  const memory = new Map<string, string>();
  return {
    getItem(key) {
      try {
        return window[kind].getItem(key) ?? memory.get(key) ?? null;
      } catch {
        return memory.get(key) ?? null;
      }
    },
    setItem(key, value) {
      try {
        window[kind].setItem(key, value);
      } catch {
        memory.set(key, value);
      }
    },
    removeItem(key) {
      memory.delete(key);
      try {
        window[kind].removeItem(key);
      } catch {
        /* Private mode uses the temporary memory fallback. */
      }
    },
  };
}
