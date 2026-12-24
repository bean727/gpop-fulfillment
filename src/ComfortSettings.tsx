import { useState } from "react";
import { useComfort } from "./deviceConvenience";
export default function ComfortSettings() {
  const { value, setValue } = useComfort();
  const [storage, setStorage] = useState("");
  return (
    <section className="panel padded comfort-settings">
      <h3>Phone conveniences</h3>
      <p className="muted">
        Optional controls saved on this device. Your existing layout stays
        selected until you change it.
      </p>
      {(
        [
          ["oneHand", "Show browsing shortcuts near my thumb"],
          ["simpleVisuals", "Simplify decorative backgrounds and shadows"],
          ["highContrast", "Use stronger text and border contrast"],
          ["lowData", "Load catalog photos only when I open a product"],
        ] as const
      ).map(([key, label]) => (
        <label className="comfort-choice" key={key}>
          <input
            type="checkbox"
            checked={value[key]}
            onChange={(e) => setValue({ ...value, [key]: e.target.checked })}
          />
          <span>{label}</span>
        </label>
      ))}
      {value.oneHand && (
        <>
          <p className="muted">
            Search, recent pages and return to top on browsing pages.
          </p>
          <label className="field">
            <span>Thumb side</span>
            <select
              value={value.thumb}
              onChange={(e) =>
                setValue({
                  ...value,
                  thumb: e.target.value === "left" ? "left" : "right",
                })
              }
            >
              <option value="right">Right</option>
              <option value="left">Left</option>
            </select>
          </label>
        </>
      )}
      <details>
        <summary>Browser storage</summary>
        <p className="muted">
          An estimate for this site's storage on this device, across your saved
          accounts.
        </p>
        <button
          type="button"
          className="secondary"
          onClick={async () => {
            try {
              if (!navigator.storage?.estimate) {
                setStorage(
                  "Storage estimates are unavailable in this browser.",
                );
                return;
              }
              const estimate = await navigator.storage.estimate();
              setStorage(
                `About ${((estimate.usage || 0) / 1048576).toFixed(1)} MB used${estimate.quota ? ` of ${(estimate.quota / 1048576).toFixed(0)} MB available` : ""}.`,
              );
            } catch {
              setStorage("This browser could not provide a storage estimate.");
            }
          }}
        >
          Check device storage
        </button>
        <p role="status">{storage}</p>
      </details>
    </section>
  );
}
