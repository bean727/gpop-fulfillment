import { expect, it, vi } from "vitest";
import { createProductDraftSaver } from "../src/productDraftSave";
const fields = {
  name: "Gold watch",
  category: "Watches",
  suggested_resale: "",
};
it("creates one shared product before attaching its prepared photos and leaves unknown price empty", async () => {
  const save = vi.fn().mockResolvedValue({ id: "new-product", code: "W41" }),
    upload = vi.fn().mockResolvedValue("private/photo.jpg"),
    attach = vi.fn().mockResolvedValue(undefined);
  const file = new File(["image"], "photo.jpg", { type: "image/jpeg" });
  await createProductDraftSaver({}, { save, upload, attach })(fields, [file]);
  expect(save.mock.calls[0][0]).toMatchObject({
    id: "",
    name: "Gold watch",
    suggested_resale_cents: null,
  });
  expect(upload).toHaveBeenCalledWith(file);
  expect(attach).toHaveBeenCalledWith("new-product", "private/photo.jpg");
});
it("retries a failed attachment using the same product and path without reattaching completed photos", async () => {
  const save = vi.fn().mockResolvedValue({ id: "new-product", code: "W41" }),
    upload = vi
      .fn()
      .mockResolvedValueOnce("first.jpg")
      .mockResolvedValueOnce("second.jpg");
  const attach = vi
    .fn()
    .mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValue(undefined);
  const files = [new File(["1"], "a.jpg"), new File(["2"], "b.jpg")];
  const persist = createProductDraftSaver({}, { save, upload, attach });
  await expect(persist(fields, files)).rejects.toThrow("Product details saved");
  await persist({ ...fields, name: "Updated watch" }, files);
  expect(save.mock.calls[1][0]).toMatchObject({
    id: "new-product",
    expected_name: "Gold watch",
  });
  expect(upload).toHaveBeenCalledTimes(2);
  expect(attach.mock.calls).toEqual([
    ["new-product", "first.jpg"],
    ["new-product", "second.jpg"],
    ["new-product", "second.jpg"],
  ]);
});
it("does not upload photos when validation or authorization rejects the product", async () => {
  const upload = vi.fn(),
    attach = vi.fn(),
    save = vi
      .fn()
      .mockRejectedValue(new Error("Administrator access required"));
  await expect(
    createProductDraftSaver({}, { save, upload, attach })(fields, [
      new File(["a"], "a.jpg"),
    ]),
  ).rejects.toThrow("Administrator");
  expect(upload).not.toHaveBeenCalled();
  expect(attach).not.toHaveBeenCalled();
});
it("finalizes photos in displayed order and checkpoints the identity before a failed media save", async () => {
  const id = "10000000-0000-0000-0000-000000000088";
  const file = new File(["new"], "new.jpg");
  const save = vi.fn().mockResolvedValue({ id, code: "W88" }),
    upload = vi.fn().mockResolvedValue("uploaded.jpg"),
    media = vi
      .fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue(undefined),
    onIdentity = vi.fn();
  const persist = createProductDraftSaver({}, { save, upload, media });
  const options = {
    media: [
      { id: "new", file },
      { id: "existing", path: "existing.jpg" },
    ],
    onIdentity,
  };
  await expect(persist(fields, [file], options)).rejects.toThrow(
    "Product details saved",
  );
  expect(onIdentity).toHaveBeenCalledWith({
    id,
    code: "W88",
    name: "Gold watch",
  });
  await persist(fields, [file], options);
  expect(upload).toHaveBeenCalledOnce();
  expect(media).toHaveBeenLastCalledWith(id, ["uploaded.jpg", "existing.jpg"]);
  const restarted = createProductDraftSaver({}, { save, upload, media });
  await restarted(
    { ...fields, __saved_product_id: id, __saved_product_name: "Gold watch" },
    [],
    { media: [{ id: "old", path: "existing.jpg" }] },
  );
  expect(save.mock.calls.at(-1)?.[0]).toMatchObject({
    id,
    expected_name: "Gold watch",
  });
});
