import { useEffect, useState } from "react";
import { moveEntry } from "./productImprovements";
export const overviewCardNames = (admin: boolean) =>
  admin
    ? [
        "Active sellers",
        "Payments to verify",
        "Open fulfillments",
        "Low stock variants",
        "Pending invitations",
        "Pending credit requests",
        "Credits issued",
        "Orders shipped",
      ]
    : [
        "Available credits",
        "Reserved credits",
        "Orders in progress",
        "Orders shipped",
      ];
type Preferences = { cards: string[]; attentionOnly: boolean };
export function validOverviewPreferences(
  value: unknown,
  admin: boolean,
): Preferences {
  const allowed = overviewCardNames(admin),
    raw =
      value && typeof value === "object"
        ? (value as Record<string, unknown>)
        : {};
  const cards = Array.isArray(raw.cards)
    ? [
        ...new Set(
          raw.cards.filter(
            (card): card is string =>
              typeof card === "string" && allowed.includes(card),
          ),
        ),
      ]
    : allowed;
  return {
    cards: cards.length ? cards : allowed,
    attentionOnly: admin && raw.attentionOnly === true,
  };
}
export function useOverviewPreferences(account: string, admin: boolean) {
  const key = `gpop:overview:${account}:${admin ? "admin" : "seller"}`;
  const [saved, setSaved] = useState<{
    key: string;
    value: Preferences;
  } | null>(null);
  useEffect(() => {
    const read = () => {
      let raw;
      try {
        raw = JSON.parse(localStorage.getItem(key) || "null");
      } catch {}
      setSaved({ key, value: validOverviewPreferences(raw, admin) });
    };
    read();
    const sync = (event: StorageEvent) => {
      if (event.key === key || event.key === null) read();
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [key, admin]);
  const value =
    saved?.key === key ? saved.value : validOverviewPreferences(null, admin);
  const update = (next: Preferences) => {
    const value = validOverviewPreferences(next, admin);
    setSaved({ key, value });
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  };
  return { value, update };
}
export default function OverviewSettings({
  admin,
  value,
  onChange,
}: {
  admin: boolean;
  value: Preferences;
  onChange: (value: Preferences) => void;
}) {
  return (
    <section className="panel padded">
      <h3>Overview cards</h3>
      <p className="muted">
        Choose and reorder your overview cards. Saved for this account on this
        device.
      </p>
      {value.cards.map((card, index) => (
        <div className="overview-card-setting" key={card}>
          <span>{card}</span>
          <div>
            <button
              type="button"
              className="secondary small"
              disabled={!index}
              aria-label={`Move ${card} earlier`}
              onClick={() =>
                onChange({
                  ...value,
                  cards: moveEntry(value.cards, index, index - 1),
                })
              }
            >
              ↑
            </button>
            <button
              type="button"
              className="secondary small"
              disabled={index === value.cards.length - 1}
              aria-label={`Move ${card} later`}
              onClick={() =>
                onChange({
                  ...value,
                  cards: moveEntry(value.cards, index, index + 1),
                })
              }
            >
              ↓
            </button>
          </div>
        </div>
      ))}
      <fieldset className="overview-card-choices">
        <legend>Visible cards</legend>
        {overviewCardNames(admin).map((card) => (
          <label key={card}>
            <input
              type="checkbox"
              checked={value.cards.includes(card)}
              disabled={value.cards.length === 1 && value.cards.includes(card)}
              onChange={(event) =>
                onChange({
                  ...value,
                  cards: event.target.checked
                    ? [...value.cards, card]
                    : value.cards.filter((saved) => saved !== card),
                })
              }
            />
            {card}
          </label>
        ))}
      </fieldset>
      {admin && (
        <label className="overview-card-choices">
          <input
            type="checkbox"
            checked={value.attentionOnly}
            onChange={(event) =>
              onChange({ ...value, attentionOnly: event.target.checked })
            }
          />{" "}
          Focus overview on items needing attention
        </label>
      )}
      <button
        type="button"
        className="secondary"
        onClick={() => onChange(validOverviewPreferences(null, admin))}
      >
        Reset overview
      </button>
    </section>
  );
}
