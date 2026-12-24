import { useEffect, useState } from "react";
import { ArrowUp, ArrowDown, RotateCcw } from "lucide-react";
import { validBookmarks } from "./navBookmarks";
import { navigationPresets } from "./navigationPresets";
export function useNavBookmarks(
  account: string,
  role: string,
  allowed: readonly string[],
  defaults: readonly string[],
) {
  const key = `gpop:bottom-nav:${account}:${role}`;
  const [saved, setSaved] = useState<{ key: string; routes: string[] } | null>(
    null,
  );
  const allowedKey = allowed.join("|"),
    defaultKey = defaults.join("|");
  useEffect(() => {
    const read = () => {
      let value: unknown;
      try {
        value = JSON.parse(localStorage.getItem(key) || "null");
      } catch {}
      setSaved({ key, routes: validBookmarks(value, allowed, defaults) });
    };
    read();
    const sync = (e: StorageEvent) => {
      if (e.key === key || e.key === null) read();
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [key, allowedKey, defaultKey]);
  const value =
    saved?.key === key
      ? validBookmarks(saved.routes, allowed, defaults)
      : [...defaults];
  const update = (routes: string[]) => {
    const next = validBookmarks(routes, allowed, defaults);
    setSaved({ key, routes: next });
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* Still works for this visit. */
    }
  };
  return { bookmarks: value, setBookmarks: update };
}
export default function NavigationSettings({
  pages,
  value,
  defaults,
  onChange,
}: {
  pages: readonly string[];
  value: string[];
  defaults: readonly string[];
  onChange: (routes: string[]) => void;
}) {
  return (
    <section className="panel padded navigation-settings">
      <h3>Bottom bar bookmarks</h3>
      <p>
        Choose up to five pages for quick access on your phone. Saved in this
        browser for this account.
      </p>
      <div className="bookmark-selected">
        <h4>Your bottom bar, in order</h4>
        {value.map((route, index) => (
          <div className="bookmark-row" key={route}>
            <span>
              <b>{index + 1}</b>
              {route}
            </span>
            <div>
              <button
                className="secondary small"
                type="button"
                aria-label={`Move ${route} earlier`}
                disabled={index === 0}
                onClick={() => {
                  const next = [...value];
                  [next[index - 1], next[index]] = [
                    next[index],
                    next[index - 1],
                  ];
                  onChange(next);
                }}
              >
                <ArrowUp size={16} />
              </button>
              <button
                className="secondary small"
                type="button"
                aria-label={`Move ${route} later`}
                disabled={index === value.length - 1}
                onClick={() => {
                  const next = [...value];
                  [next[index + 1], next[index]] = [
                    next[index],
                    next[index + 1],
                  ];
                  onChange(next);
                }}
              >
                <ArrowDown size={16} />
              </button>
            </div>
          </div>
        ))}
      </div>
      <p className="muted" role="status">
        {value.length} of 5 bookmarks selected. Changes apply immediately.
      </p>
      <details className="navigation-presets">
        <summary>Use a navigation preset</summary>
        <p className="muted">
          Apply a preset when you want a different set of shortcuts.
        </p>
        <div className="button-row">
          {navigationPresets(pages).map((preset) => (
            <button
              type="button"
              className="secondary"
              key={preset.name}
              onClick={() => onChange(preset.routes)}
            >
              {preset.name}
            </button>
          ))}
        </div>
      </details>
      <fieldset className="bookmark-choices">
        <legend>Available pages</legend>
        {pages.map((route) => (
          <label key={route}>
            <input
              type="checkbox"
              checked={value.includes(route)}
              disabled={
                value.includes(route) ? value.length === 1 : value.length >= 5
              }
              onChange={(e) =>
                onChange(
                  e.target.checked
                    ? [...value, route]
                    : value.filter((r) => r !== route),
                )
              }
            />
            <span>{route}</span>
          </label>
        ))}
      </fieldset>
      <button
        type="button"
        className="secondary"
        onClick={() => onChange([...defaults])}
      >
        <RotateCcw size={15} /> Reset bottom bar
      </button>
    </section>
  );
}
