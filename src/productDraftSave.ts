type Fields = Record<string, FormDataEntryValue>;
type Saved = { id: string; code: string };
/** Retain the created identity and uploaded paths when a photo needs retrying. */
export function createProductDraftSaver(
  product: { id?: string; name?: string },
  actions: {
    save: (payload: Record<string, unknown>) => Promise<Saved>;
    upload: (photo: File) => Promise<string>;
    attach: (productId: string, path: string) => Promise<void>;
  },
) {
  let id = product.id || "",
    expectedName = product.name;
  const paths = new Map<File, string>(),
    attached = new Set<File>();
  return async (fields: Fields, photos: File[]) => {
    const raw = String(fields.suggested_resale || "").trim();
    const saved = await actions.save({
      ...fields,
      id,
      expected_name: expectedName,
      suggested_resale_cents: raw === "" ? null : Math.round(Number(raw) * 100),
    });
    id = saved.id;
    expectedName = String(fields.name || "").trim();
    try {
      for (const photo of photos) {
        if (attached.has(photo)) continue;
        let path = paths.get(photo);
        if (!path) {
          path = await actions.upload(photo);
          paths.set(photo, path);
        }
        await actions.attach(id, path);
        attached.add(photo);
      }
    } catch (failure) {
      const detail =
        failure && typeof failure === "object" && "message" in failure
          ? String(failure.message)
          : "Check your connection.";
      throw new Error(
        `Product details saved, but a photo could not be saved. Keep this form open and press Save product to retry. ${detail}`,
      );
    }
    return saved;
  };
}
