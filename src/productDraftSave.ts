type Fields = Record<string, FormDataEntryValue>;
type Saved = { id: string; code: string };
export type ProductCheckpoint = Saved & { name: string };
import type { ProductMedia } from "./ProductPhotos";
/** Retain the created identity and uploaded paths when a photo needs retrying. */
export function createProductDraftSaver(
  product: { id?: string; name?: string },
  actions: {
    save: (payload: Record<string, unknown>) => Promise<Saved>;
    upload: (photo: File) => Promise<string>;
    attach?: (productId: string, path: string) => Promise<void>;
    media?: (productId: string, paths: string[]) => Promise<void>;
  },
) {
  let id = product.id || "",
    expectedName = product.name;
  const paths = new Map<File, string>(),
    attached = new Set<File>();
  return async (
    fields: Fields,
    photos: File[],
    options?: {
      media: ProductMedia[];
      onIdentity?: (value: ProductCheckpoint) => void | Promise<void>;
    },
  ) => {
    if (
      !id &&
      typeof fields.__saved_product_id === "string" &&
      /^[a-f0-9-]{36}$/i.test(fields.__saved_product_id)
    ) {
      id = fields.__saved_product_id;
      expectedName = String(fields.__saved_product_name || "");
    }
    const raw = String(fields.suggested_resale || "").trim();
    const saved = await actions.save({
      ...fields,
      id,
      expected_name: expectedName,
      suggested_resale_cents: raw === "" ? null : Math.round(Number(raw) * 100),
      tags:
        typeof fields.tags === "string"
          ? fields.tags
              .split(",")
              .map((value) => value.trim())
              .filter(Boolean)
          : [],
      attributes: Object.fromEntries(
        Object.entries(fields)
          .filter(
            ([key, value]) =>
              key.startsWith("attribute_") &&
              typeof value === "string" &&
              value.trim(),
          )
          .map(([key, value]) => [key.slice(10), String(value).trim()]),
      ),
    });
    id = saved.id;
    expectedName = String(fields.name || "").trim();
    await options?.onIdentity?.({ ...saved, name: expectedName });
    try {
      for (const photo of photos) {
        if (attached.has(photo)) continue;
        let path = paths.get(photo);
        if (!path) {
          path = await actions.upload(photo);
          paths.set(photo, path);
        }
        if (!actions.media) {
          await actions.attach?.(id, path);
          attached.add(photo);
        }
      }
      if (actions.media)
        await actions.media(
          id,
          options
            ? options.media
                .map((item) => (item.file ? paths.get(item.file)! : item.path!))
                .filter(Boolean)
            : photos.map((photo) => paths.get(photo)!),
        );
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
