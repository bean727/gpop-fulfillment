import { createContext, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Moon, Sun } from "lucide-react";
import { savedSkin, validSkin, workspaceThemes } from "./workspaceThemes";

type Appearance = "system" | "light" | "dark";
type ColorTheme = "light" | "dark";
const storageKey = "gpop-appearance";
function savedAppearance(): Appearance {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    /* The preference still works for this visit when storage is unavailable. */
  }
  return "system";
}
const ThemeContext = createContext<{
  appearance: Appearance;
  theme: ColorTheme;
  setAppearance: (value: Appearance) => void;
  skin: string;
  setSkin: (value: string) => void;
}>({
  appearance: "system",
  theme: "light",
  setAppearance: () => {},
  skin: "classic",
  setSkin: () => {},
});

export const useTheme = () => useContext(ThemeContext);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [appearance, setAppearance] = useState<Appearance>(savedAppearance);
  const [skin, setSkin] = useState(savedSkin);
  const [systemDark, setSystemDark] = useState(
    () => matchMedia("(prefers-color-scheme: dark)").matches,
  );
  const theme: ColorTheme =
    appearance === "system" ? (systemDark ? "dark" : "light") : appearance;
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    const change = () => setSystemDark(media.matches);
    media.addEventListener("change", change);
    const sync = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null)
        setAppearance(savedAppearance());
      if (event.key === "gpop-workspace-theme" || event.key === null)
        setSkin(savedSkin());
    };
    window.addEventListener("storage", sync);
    return () => {
      media.removeEventListener("change", change);
      window.removeEventListener("storage", sync);
    };
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", theme === "dark" ? "#10151e" : "#f6f7f9");
    globalThis.GPOPThemes?.apply(document, skin, theme);
  }, [theme, skin]);
  const choose = (value: Appearance) => {
    setAppearance(value);
    try {
      localStorage.setItem(storageKey, value);
    } catch {
      /* Keep the in-memory preference. */
    }
  };
  return (
    <ThemeContext.Provider
      value={{
        appearance,
        theme,
        setAppearance: choose,
        skin,
        setSkin: (value) => {
          const selected = validSkin(value);
          setSkin(selected);
          try {
            localStorage.setItem("gpop-workspace-theme", selected);
          } catch {}
        },
      }}
    >
      {children}
      <div className="auth-appearance">
        <ThemeToggle />
      </div>
    </ThemeContext.Provider>
  );
}

export function ThemeToggle() {
  const { theme, setAppearance } = useTheme();
  const label =
    theme === "dark" ? "Switch to light mode" : "Switch to dark mode";
  return (
    <button
      className="theme-toggle"
      aria-label={label}
      title={label}
      onClick={() => setAppearance(theme === "dark" ? "light" : "dark")}
    >
      {theme === "dark" ? <Sun size={20} /> : <Moon size={20} />}
    </button>
  );
}

export function AppearanceSettings() {
  const { appearance, setAppearance, skin, setSkin, theme: mode } = useTheme();
  return (
    <section className="panel padded appearance-settings">
      <h3>Appearance</h3>
      <p className="muted">
        Choose the look of your workspace. Your choice is saved on this device.
      </p>
      <label className="field">
        <span>Color mode</span>
        <select
          value={appearance}
          onChange={(event) => setAppearance(event.target.value as Appearance)}
        >
          <option value="system">Use device setting</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
      </label>
      <fieldset className="workspace-theme-picker">
        <legend>Workspace theme</legend>
        <p className="muted">
          Every theme works in light and dark mode, including Depop Tools.
        </p>
        <div className="workspace-theme-grid">
          {workspaceThemes.map((theme) => (
            <button
              type="button"
              key={theme.id}
              className="workspace-theme-card"
              data-theme-preview={theme.id}
              aria-pressed={skin === theme.id}
              onClick={() => setSkin(theme.id)}
            >
              <span
                className="workspace-theme-preview"
                aria-hidden="true"
                style={{
                  background: theme[mode][0],
                  borderColor: theme[mode][6],
                  borderRadius: theme.design?.radius,
                }}
              >
                <span
                  className="theme-mini-sidebar"
                  style={{
                    background: theme[mode][1],
                    borderColor: theme[mode][6],
                  }}
                >
                  <i style={{ background: theme.accent }} />
                  <i style={{ background: theme[mode][6] }} />
                  <i style={{ background: theme[mode][6] }} />
                </span>
                <span className="theme-mini-workspace">
                  <i
                    style={{
                      background: `linear-gradient(120deg,${theme.accent},${theme.glow})`,
                      borderRadius: theme.design?.radius,
                    }}
                  />
                  <span>
                    <i style={{ background: theme[mode][1] }} />
                    <i style={{ background: theme[mode][1] }} />
                    <i style={{ background: theme[mode][1] }} />
                  </span>
                </span>
              </span>
              <span
                className="workspace-theme-title"
                style={{ fontFamily: theme.design?.heading }}
              >
                {theme.name}
                <span aria-hidden="true">{skin === theme.id ? "✓" : "○"}</span>
              </span>
              <span className="workspace-theme-description">
                {theme.description}
              </span>
            </button>
          ))}
        </div>
      </fieldset>
    </section>
  );
}
