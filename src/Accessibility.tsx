import { createContext, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { MotionConfig } from "motion/react";
type Preferences = {
  text: "standard" | "large" | "larger";
  motion: "system" | "reduced";
};
const defaults: Preferences = { text: "standard", motion: "system" };
function read(): Preferences {
  try {
    const raw = JSON.parse(
      localStorage.getItem("gpop:accessibility") || "null",
    );
    return {
      text: ["large", "larger"].includes(raw?.text) ? raw.text : "standard",
      motion: raw?.motion === "reduced" ? "reduced" : "system",
    };
  } catch {
    return defaults;
  }
}
const Context = createContext<{
  preferences: Preferences;
  setPreferences: (value: Preferences) => void;
  reducedMotion: boolean;
}>({ preferences: defaults, setPreferences() {}, reducedMotion: false });
export const useAccessibility = () => useContext(Context);
export function AccessibilityProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState(read),
    [deviceReduced, setDeviceReduced] = useState(
      () => matchMedia("(prefers-reduced-motion: reduce)").matches,
    );
  const reducedMotion = preferences.motion === "reduced" || deviceReduced;
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)"),
      sync = () => setDeviceReduced(media.matches);
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.textSize = preferences.text;
    document.documentElement.dataset.reduceMotion = String(reducedMotion);
    try {
      localStorage.setItem("gpop:accessibility", JSON.stringify(preferences));
    } catch {}
  }, [preferences, reducedMotion]);
  return (
    <Context.Provider value={{ preferences, setPreferences, reducedMotion }}>
      <MotionConfig reducedMotion={reducedMotion ? "always" : "user"}>
        {children}
      </MotionConfig>
    </Context.Provider>
  );
}
export function AccessibilitySettings() {
  const { preferences, setPreferences } = useAccessibility();
  return (
    <section className="panel padded">
      <h3>Reading & motion</h3>
      <p className="muted">
        Adjust GPOP on this device. Your device's reduced-motion setting is
        respected automatically.
      </p>
      <label className="field">
        <span>Text size</span>
        <select
          value={preferences.text}
          onChange={(event) =>
            setPreferences({
              ...preferences,
              text: event.target.value as Preferences["text"],
            })
          }
        >
          <option value="standard">Standard</option>
          <option value="large">Large</option>
          <option value="larger">Larger</option>
        </select>
      </label>
      <label className="field">
        <span>Animations</span>
        <select
          value={preferences.motion}
          onChange={(event) =>
            setPreferences({
              ...preferences,
              motion: event.target.value as Preferences["motion"],
            })
          }
        >
          <option value="system">Follow device setting</option>
          <option value="reduced">Reduce animations</option>
        </select>
      </label>
    </section>
  );
}
