import { createContext, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import {
  WifiOff,
  Smartphone,
  Share,
  PlusSquare,
  CheckCircle2,
} from "lucide-react";
import { keyboardVisible } from "./mobileComfort";

const Connection = createContext(true);
export const useOnline = () => useContext(Connection);

export function AppComfort({ children }: { children: ReactNode }) {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    const viewport = window.visualViewport;
    let lastWidth = window.innerWidth;
    let baseline = window.innerHeight,
      frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const element = document.activeElement;
        const editing =
          !!element?.matches(
            'input:not([type="checkbox"]):not([type="radio"]):not([type="file"]), textarea, [contenteditable="true"]',
          ) || element?.tagName === "IFRAME";
        if (!editing || Math.abs(window.innerWidth - lastWidth) > 60)
          baseline = window.innerHeight;
        lastWidth = window.innerWidth;
        const visible = viewport?.height || window.innerHeight;
        document.documentElement.dataset.keyboardOpen = String(
          keyboardVisible(
            Math.max(baseline, window.innerHeight),
            visible,
            editing,
            viewport?.scale || 1,
          ),
        );
      });
    };
    viewport?.addEventListener("resize", update);
    window.addEventListener("resize", update);
    document.addEventListener("focusin", update);
    document.addEventListener("focusout", update);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
      viewport?.removeEventListener("resize", update);
      window.removeEventListener("resize", update);
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", update);
      delete document.documentElement.dataset.keyboardOpen;
    };
  }, []);
  return (
    <Connection.Provider value={online}>
      {!online && (
        <div className="connection-banner" role="status">
          <WifiOff size={18} aria-hidden="true" />
          <span>
            You’re offline. Keep this page open and reconnect before submitting.
          </span>
        </div>
      )}
      {children}
    </Connection.Provider>
  );
}

export function InstallSettings() {
  const [standalone, setStandalone] = useState(
    () =>
      matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true,
  );
  useEffect(() => {
    const media = matchMedia("(display-mode: standalone)");
    const sync = () =>
      setStandalone(
        media.matches ||
          (navigator as Navigator & { standalone?: boolean }).standalone ===
            true,
      );
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  return (
    <section className="panel padded install-settings">
      <div className="install-heading">
        <img src="/gpop-icon-180.png" alt="" width="52" height="52" />
        <div>
          <h3>GPOP on your Home Screen</h3>
          <p>One tap to your fulfillment workspace.</p>
        </div>
      </div>
      {standalone ? (
        <p className="install-active">
          <CheckCircle2 size={18} /> You’re using the Home Screen app.
        </p>
      ) : (
        <details>
          <summary>
            <Smartphone size={18} /> Add GPOP to your iPhone
          </summary>
          <ol>
            <li>
              Open GPOP in <strong>Safari</strong>.
            </li>
            <li>
              Tap <strong>Share</strong> <Share size={15} aria-hidden="true" />{" "}
              in the browser menu.
            </li>
            <li>
              Choose <strong>Add to Home Screen</strong>{" "}
              <PlusSquare size={15} aria-hidden="true" />. You may need to
              scroll down.
            </li>
            <li>
              Turn on <strong>Open as Web App</strong> if shown, then tap{" "}
              <strong>Add</strong>.
            </li>
          </ol>
          <p>Open the new GPOP icon and sign in if asked.</p>
        </details>
      )}
    </section>
  );
}
