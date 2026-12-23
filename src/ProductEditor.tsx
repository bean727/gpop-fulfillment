import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import ProductCategoryField from "./ProductCategoryField";
import { productCategories } from "./productFields";
import ListingPhoto from "./ListingPhoto";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
function DraftPhoto({
  file,
  number,
  remove,
}: {
  file: File;
  number: number;
  remove: () => void;
}) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const value = URL.createObjectURL(file);
    setUrl(value);
    return () => URL.revokeObjectURL(value);
  }, [file]);
  return (
    <div>
      <img src={url} alt={`New product photo ${number}`} />
      <button
        type="button"
        onClick={remove}
        aria-label={`Remove photo ${number}`}
      >
        Remove
      </button>
    </div>
  );
}
export default function ProductEditor({
  product: p,
  categories,
  code,
  existingPhotos,
  onSave,
  onBusy,
}: {
  product: Record<string, any>;
  categories: unknown[];
  code: string;
  existingPhotos: string[];
  onSave: (
    fields: Record<string, FormDataEntryValue>,
    photos: File[],
  ) => Promise<void>;
  onBusy: (busy: boolean) => void;
}) {
  const [photos, setPhotos] = useState<File[]>([]),
    [photoEditor, setPhotoEditor] = useState(0),
    [pendingPhoto, setPendingPhoto] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        if (busy || pendingPhoto) return;
        const fields = Object.fromEntries(new FormData(event.currentTarget));
        setBusy(true);
        onBusy(true);
        setError("");
        try {
          await onSave(fields, photos);
        } catch (failure) {
          setError(
            failure instanceof Error
              ? failure.message
              : typeof failure === "object" && failure && "message" in failure
                ? String(failure.message)
                : "Could not save the product. Please try again.",
          );
        } finally {
          setBusy(false);
          onBusy(false);
        }
      }}
    >
      <fieldset disabled={busy} className="product-editor-fields">
        <p className="muted product-editor-intro">
          Add the details once. They stay in sync across your catalog, shipping,
          and Depop Tools.
        </p>
        <div className="product-editor-section">
          <h3>Product basics</h3>
          <Field label="Product name">
            <input
              name="name"
              defaultValue={p.name || ""}
              required
              maxLength={160}
              placeholder="What are you selling?"
              autoFocus
            />
          </Field>
          <ProductCategoryField
            categories={categories}
            current={p.category || ""}
          />
          <Field label="Condition">
            <select name="condition" defaultValue={p.condition || ""}>
              <option value="">Not provided</option>
              {productCategories(
                [
                  "Brand new",
                  "Like new",
                  "Excellent condition",
                  "Very good",
                  "Good",
                  "Used",
                ],
                p.condition || "",
              ).map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Description">
            <textarea
              name="description"
              defaultValue={p.description || ""}
              maxLength={10000}
              rows={4}
              placeholder="Describe the item, materials, and finish."
            />
          </Field>
        </div>
        <div className="product-editor-section">
          <h3>Code, price &amp; listing</h3>
          <Field label="Item code">
            <input
              name="code"
              defaultValue={code}
              readOnly={!!code}
              maxLength={7}
              placeholder="Assigned automatically if left blank"
            />
          </Field>
          <p className="field-help">
            Existing codes stay fixed so past labels and orders keep matching.
          </p>
          <Field label="Suggested resale price (optional)">
            <input
              name="suggested_resale"
              type="number"
              min="0"
              max="9999999.99"
              step="0.01"
              defaultValue={
                p.suggested_resale_cents == null
                  ? ""
                  : (p.suggested_resale_cents / 100).toFixed(2)
              }
              placeholder="Leave blank if unknown"
            />
          </Field>
          <Field label="Depop listing URL (optional)">
            <input
              name="depop_listing_url"
              type="url"
              defaultValue={p.depop_listing_url || ""}
              placeholder="https://www.depop.com/products/…"
              maxLength={500}
            />
          </Field>
        </div>
        <details
          className="product-editor-extra"
          open={!!(p.dimensions || p.weight || p.specifications)}
        >
          <summary>More details (optional)</summary>
          <Field label="Dimensions">
            <input
              name="dimensions"
              defaultValue={p.dimensions || ""}
              maxLength={400}
              placeholder="e.g. length or measurements"
            />
          </Field>
          <Field label="Weight">
            <input
              name="weight"
              defaultValue={p.weight || ""}
              maxLength={100}
            />
          </Field>
          <Field label="Specifications">
            <textarea
              name="specifications"
              defaultValue={p.specifications || ""}
              maxLength={10000}
              rows={3}
            />
          </Field>
        </details>
        <section className="product-editor-section">
          <h3>Photos</h3>
          <p className="field-help">
            Take or choose a photo, crop it, then add it to this product. You
            can add several photos before saving.
          </p>
          {existingPhotos.length > 0 && (
            <div className="product-photo-drafts">
              {existingPhotos.map((url, i) => (
                <img
                  key={url}
                  src={url}
                  alt={`Existing product photo ${i + 1}`}
                />
              ))}
            </div>
          )}
          <div className="product-photo-drafts">
            {photos.map((photo, i) => (
              <DraftPhoto
                key={i}
                file={photo}
                number={i + 1}
                remove={() =>
                  setPhotos((current) =>
                    current.filter((_, index) => index !== i),
                  )
                }
              />
            ))}
          </div>
          <ListingPhoto
            key={photoEditor}
            staged
            onSelectionChange={setPendingPhoto}
            onUpload={async (prepare) => {
              const photo = await prepare();
              if (photo.size > 10 * 1024 * 1024)
                throw new Error(
                  "Photos must be 10 MB or smaller. Try cropping the photo.",
                );
              setPhotos((current) => [...current, photo]);
              setPendingPhoto(false);
              setPhotoEditor((current) => current + 1);
            }}
          />
          {pendingPhoto && (
            <p className="field-help">
              Choose "Add cropped photo" or "Use original" before saving, or{" "}
              <button
                type="button"
                className="product-photo-discard"
                onClick={() => {
                  setPendingPhoto(false);
                  setPhotoEditor((current) => current + 1);
                }}
              >
                discard this photo
              </button>
              .
            </p>
          )}
        </section>

        {error && (
          <p role="alert" className="listing-photo-error">
            {error}
          </p>
        )}
        <button
          className="primary full"
          type="submit"
          disabled={busy || pendingPhoto}
        >
          {busy ? "Saving product & photos..." : "Save product"}
        </button>
      </fieldset>
    </form>
  );
}
