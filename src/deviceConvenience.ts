import { useEffect, useState } from "react";
const ephemeral = new Map<string, unknown>();
const eventName = "gpop:device-preference";
function read<T>(key: string, fallback: T, validate: (raw: unknown) => T): T {
  if (ephemeral.has(key)) return validate(ephemeral.get(key));
  try {
    return validate(JSON.parse(localStorage.getItem(key) || "null"));
  } catch {
    return fallback;
  }
}
export function useDeviceSetting<T>(
  key: string,
  fallback: T,
  validate: (raw: unknown) => T,
) {
  const [state, setState] = useState(() => ({
    key,
    value: read(key, fallback, validate),
  }));
  useEffect(() => {
    const refresh = () =>
      setState({ key, value: read(key, fallback, validate) });
    refresh();
    const storage = (e: StorageEvent) => {
      if (e.key === key || e.key === null) {
        ephemeral.delete(key);
        refresh();
      }
    };
    const local = (e: Event) => {
      if ((e as CustomEvent).detail === key) refresh();
    };
    window.addEventListener("storage", storage);
    window.addEventListener(eventName, local);
    return () => {
      window.removeEventListener("storage", storage);
      window.removeEventListener(eventName, local);
    };
  }, [key]);
  return [
    state.key === key ? state.value : read(key, fallback, validate),
    (next: T) => {
      const value = validate(next);
      try {
        localStorage.setItem(key, JSON.stringify(value));
        ephemeral.delete(key);
      } catch {
        ephemeral.set(key, value);
      }
      setState({ key, value });
      window.dispatchEvent(new CustomEvent(eventName, { detail: key }));
    },
  ] as const;
}
export type Recent = { id: string; at: number };
export function validRecents(raw: unknown, now = Date.now()): Recent[] {
  return Array.isArray(raw)
    ? raw
        .filter(
          (x): x is Recent =>
            !!x &&
            typeof x.id === "string" &&
            x.id.length > 0 &&
            x.id.length <= 160 &&
            Number.isFinite(x.at) &&
            x.at <= now + 60000 &&
            x.at > now - 30 * 86400000,
        )
        .filter((x, i, a) => a.findIndex((y) => y.id === x.id) === i)
        .slice(0, 12)
    : [];
}
export function rememberRecent(
  list: Recent[],
  id: string,
  now = Date.now(),
): Recent[] {
  return validRecents(
    [{ id: id.trim(), at: now }, ...list.filter((x) => x.id !== id.trim())],
    now,
  );
}
export type Comfort = {
  oneHand: boolean;
  thumb: "left" | "right";
  simpleVisuals: boolean;
  highContrast: boolean;
  lowData: boolean;
};
export const defaultComfort: Comfort = {
  oneHand: false,
  thumb: "right",
  simpleVisuals: false,
  highContrast: false,
  lowData: false,
};
export function validComfort(raw: unknown): Comfort {
  const value = (raw && typeof raw === "object" ? raw : {}) as Record<
    string,
    unknown
  >;
  return {
    oneHand: value.oneHand === true,
    thumb: value.thumb === "left" ? "left" : "right",
    simpleVisuals: value.simpleVisuals === true,
    highContrast: value.highContrast === true,
    lowData: value.lowData === true,
  };
}
export function useComfort() {
  const [value, setValue] = useDeviceSetting(
    "gpop:comfort-v1",
    defaultComfort,
    validComfort,
  );
  useEffect(() => {
    const d = document.documentElement.dataset;
    d.simpleVisuals = String(value.simpleVisuals);
    d.highContrast = String(value.highContrast);
    d.lowData = String(value.lowData);
    d.reachability = String(value.oneHand);
    d.thumbSide = value.thumb;
  }, [value]);
  return { value, setValue };
}
export function normalizedSearch(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
function oneEdit(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i] === b[i]) continue;
    return a.length > b.length
      ? a.slice(i + 1) === b.slice(i)
      : b.length > a.length
        ? a.slice(i) === b.slice(i + 1)
        : a.slice(i + 1) === b.slice(i + 1) ||
          (a[i] === b[i + 1] &&
            a[i + 1] === b[i] &&
            a.slice(i + 2) === b.slice(i + 2));
  }
  return true;
}
export function productMatches(
  query: string,
  text: string,
  codes: string[],
  similar = false,
): boolean {
  const compact = query.trim().toUpperCase().replace(/\s+/g, "");
  if (/^[A-Z]{1,3}[0-9]{1,4}$/.test(compact)) return codes.includes(compact);
  const wanted = normalizedSearch(query).split(" ").filter(Boolean),
    found = normalizedSearch([text, ...codes].join(" "));
  return wanted.every(
    (word) =>
      (/^[a-z]{1,3}[0-9]{1,4}$/.test(word)
        ? codes.includes(word.toUpperCase())
        : found.includes(word)) ||
      (similar &&
        !/^[a-z]{1,3}[0-9]{1,4}$/.test(word) &&
        word.length >= 4 &&
        found
          .split(" ")
          .some((token) => token.length >= 4 && oneEdit(word, token))),
  );
}
export function productAvailable(
  variants: { track_stock?: boolean; stock?: number; committed?: number }[],
) {
  return (
    !variants.length ||
    variants.some(
      (v) =>
        v.track_stock === false || Number(v.stock) - Number(v.committed) > 0,
    )
  );
}
