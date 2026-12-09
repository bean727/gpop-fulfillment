import type { Row } from "./domain";
export type SubmittedOrderItem = {
  id: string;
  productId: string;
  name: string;
  variant: string;
  code: string;
  sku: string;
  quantity: number;
  uncredited: boolean;
};
export function submittedOrderItems(
  requestId: string,
  items: Row[],
  products: Row[],
  variants: Row[],
  codes: Row[],
): SubmittedOrderItem[] {
  const lines = items.filter((item) => item.request_id === requestId);
  if (!lines.length)
    throw new Error(
      "The fulfillment order's items could not be loaded. Refresh before importing.",
    );
  return lines.map((item) => {
    const variant = variants.find((v) => v.id === item.variant_id);
    const productId = item.product_id || variant?.product_id;
    const product = products.find((p) => p.id === productId);
    if (
      !product?.name ||
      (variant && variant.product_id !== productId) ||
      !Number.isSafeInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > 100000
    )
      throw new Error(
        "A fulfillment item could not be read. Refresh before importing.",
      );
    return {
      id: item.id,
      productId,
      name: product.name,
      variant: variant?.name && variant.name !== "Default" ? variant.name : "",
      code:
        codes
          .filter((c) => c.product_id === productId)
          .map((c) => c.code)
          .sort((a, b) =>
            a.localeCompare(b, undefined, { numeric: true }),
          )[0] || "",
      sku: variant?.sku || "",
      quantity: item.quantity,
      uncredited: item.uncredited === true,
    };
  });
}
