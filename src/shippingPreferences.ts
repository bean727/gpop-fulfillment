export type ShippingPreset = {
  id: string;
  name: string;
  uncredited: boolean;
  items: { vid: string; quantity: number }[];
};
export type ShippingPreferences = {
  favorites: string[];
  recent: string[];
  marketplace: string;
  presets: ShippingPreset[];
};
const identifiers = (value: unknown, limit: number) =>
  Array.isArray(value)
    ? [
        ...new Set(
          value.filter(
            (item): item is string =>
              typeof item === "string" && item.length > 0 && item.length <= 128,
          ),
        ),
      ].slice(0, limit)
    : [];
export function validShippingPreferences(value: unknown): ShippingPreferences {
  const raw =
    value && typeof value === "object"
      ? (value as Record<string, unknown>)
      : {};
  const presets: ShippingPreset[] = Array.isArray(raw.presets)
    ? raw.presets
        .filter(
          (preset): preset is ShippingPreset =>
            !!preset &&
            typeof preset.id === "string" &&
            typeof preset.name === "string" &&
            preset.name.trim().length > 0 &&
            preset.name.length <= 60 &&
            typeof preset.uncredited === "boolean" &&
            Array.isArray(preset.items) &&
            preset.items.length > 0 &&
            preset.items.length <= 20 &&
            preset.items.every(
              (item: any) =>
                item &&
                typeof item.vid === "string" &&
                item.vid.length <= 128 &&
                Number.isSafeInteger(item.quantity) &&
                item.quantity >= 1 &&
                item.quantity <= 100000,
            ) &&
            new Set(preset.items.map((item: any) => item.vid)).size ===
              preset.items.length,
        )
        .slice(0, 20)
        .map((preset) => ({
          id: preset.id,
          name: preset.name,
          uncredited: preset.uncredited,
          items: preset.items.map((item) => ({
            vid: item.vid,
            quantity: item.quantity,
          })),
        }))
    : [];
  return {
    favorites: identifiers(raw.favorites, 100),
    recent: identifiers(raw.recent, 12),
    marketplace:
      typeof raw.marketplace === "string" &&
      raw.marketplace.trim().length > 0 &&
      raw.marketplace.length <= 100
        ? raw.marketplace
        : "Vinted",
    presets,
  };
}
export function readShippingPreferences(
  accountId: string,
): ShippingPreferences {
  try {
    return validShippingPreferences(
      JSON.parse(
        localStorage.getItem(`gpop:shipping-preferences:${accountId}`) ||
          "null",
      ),
    );
  } catch {
    return validShippingPreferences(null);
  }
}
export function writeShippingPreferences(
  accountId: string,
  value: ShippingPreferences,
) {
  try {
    localStorage.setItem(
      `gpop:shipping-preferences:${accountId}`,
      JSON.stringify(validShippingPreferences(value)),
    );
  } catch {
    /* Preferences still work during this visit. */
  }
}
export function rememberShippingItem(
  preferences: ShippingPreferences,
  id: string,
): ShippingPreferences {
  return validShippingPreferences({
    ...preferences,
    recent: [id, ...preferences.recent.filter((item) => item !== id)],
  });
}
