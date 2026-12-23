import { validLabel } from "./domain";
import type { UploadedLabel } from "./shippingUploads";
export type ShippingDraft = {
  vid: string;
  quantity: number;
  uncredited: boolean;
  bundleItems: { key: string; vid: string; quantity: number; search: string }[];
  files: File[];
  originalFiles: File[];
  marketplace: string;
  orderId: string;
  notes: string;
  idempotencyKey: string;
  uploaded: UploadedLabel[];
};
export function validShippingDraft(value: unknown): value is ShippingDraft {
  if (!value || typeof value !== "object") return false;
  const draft = value as ShippingDraft;
  return (
    typeof draft.vid === "string" &&
    draft.vid.length <= 128 &&
    Number.isFinite(draft.quantity) &&
    typeof draft.uncredited === "boolean" &&
    Array.isArray(draft.bundleItems) &&
    draft.bundleItems.length <= 19 &&
    draft.bundleItems.every(
      (item) =>
        item &&
        typeof item.key === "string" &&
        typeof item.vid === "string" &&
        Number.isFinite(item.quantity) &&
        typeof item.search === "string",
    ) &&
    Array.isArray(draft.files) &&
    draft.files.length <= 10 &&
    draft.files.every((file) => file instanceof File && validLabel(file)) &&
    Array.isArray(draft.originalFiles) &&
    draft.originalFiles.length === draft.files.length &&
    draft.originalFiles.every(
      (file) => file instanceof File && validLabel(file),
    ) &&
    typeof draft.marketplace === "string" &&
    draft.marketplace.length <= 100 &&
    typeof draft.orderId === "string" &&
    draft.orderId.length <= 200 &&
    typeof draft.notes === "string" &&
    draft.notes.length <= 2000 &&
    typeof draft.idempotencyKey === "string" &&
    /^[a-f0-9-]{36}$/i.test(draft.idempotencyKey) &&
    Array.isArray(draft.uploaded) &&
    draft.uploaded.length <= draft.files.length &&
    draft.uploaded.every(
      (item, index) =>
        item &&
        typeof item.path === "string" &&
        item.name === draft.files[index]?.name,
    )
  );
}
