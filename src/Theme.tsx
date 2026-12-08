import { createContext, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Moon, Sun } from "lucide-react";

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
}>({ appearance: "system", theme: "light", setAppearance: () => {} });

export const useTheme = () => useContext(ThemeContext);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [appearance, setAppearance] = useState<Appearance>(savedAppearance);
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
  }, [theme]);
  const choose = (value: Appearance) => {
    setAppearance(value);
    try {
      localStorage.setItem(storageKey, value);
    } catch {
      /* Keep the in-memory preference. */
    }
  };
  return (
    <ThemeContext.Provider value={{ appearance, theme, setAppearance: choose }}>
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
  const { appearance, setAppearance } = useTheme();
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
    </section>
  );
}
