import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import ProductCategoryField from "./ProductCategoryField";
import ProductPhotos from "./ProductPhotos";
import type { ProductMedia } from "./ProductPhotos";
import type { ProductCheckpoint } from "./productDraftSave";
import { productCategories } from "./productFields";
import { similarProducts, suggestCategory } from "./productImprovements";
import { readDraft, writeDraft, removeDraft } from "./deviceDrafts";
import type { Row } from "./domain";
import { nextProductCode } from './productCodes';
type Fields = Record<string, string>;
type Draft = {
  fields: Fields;
  media: ProductMedia[];
  checkpoint?: ProductCheckpoint;
};
type Props = {
  product: Row;
  products: Row[];
  categories: unknown[];
  code: string;
  codes?: Row[];
  initialMedia: ProductMedia[];
  accountId: string;
  onSave: (
    fields: Fields,
    media: ProductMedia[],
    onIdentity: (identity: ProductCheckpoint) => Promise<void>,
  ) => Promise<void>;
  onBusy: (busy: boolean) => void;
};
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
export default function ProductEditor(props: Props) {
  const key = `product:${props.accountId}:${props.product.id || props.product.__copy_media_id || "new"}`;
  const [draft, setDraft] = useState<{ savedAt: number; value: Draft } | null>(
      null,
    ),
    [restored, setRestored] = useState<Draft>(),
    [ready, setReady] = useState(false),
    [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    void readDraft<Draft>(key)
      .then((value) => {
        if (
          active &&
          value &&
          value.value?.fields &&
          Object.values(value.value.fields).every(
            (field) => typeof field === "string",
          ) &&
          Array.isArray(value.value.media) &&
          value.value.media.length <= 50 &&
          value.value.media.every(
            (item) =>
              item &&
              typeof item.id === "string" &&
              (item.file instanceof File || typeof item.path === "string"),
          )
        )
          setDraft(value);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, [key]);
  if (!ready) return <p role="status">Opening product form...</p>;
  return (
    <>
      {draft && (
        <section className="info draft-recovery">
          <strong>Unfinished product found</strong>
          <p>
            Saved on this device {new Date(draft.savedAt).toLocaleString()}.
            Restore it to continue with its details and photos.
          </p>
          <div className="button-row">
            <button
              type="button"
              onClick={() => {
                setRestored(draft.value);
                setDraft(null);
                setRevision((value) => value + 1);
              }}
            >
              Restore draft
            </button>
            <button
              type="button"
              onClick={() => {
                void removeDraft(key).catch(() => {});
                setDraft(null);
              }}
            >
              Discard saved draft
            </button>
          </div>
        </section>
      )}
      <ProductEditorForm
        key={revision}
        {...props}
        draftKey={key}
        restored={restored}
        allowAutosave={!draft}
      />
    </>
  );
}
function ProductEditorForm({
  product: p,
  products,
  categories,
  code,
  codes = [],
  initialMedia,
  onSave,
  onBusy,
  draftKey,
  restored,
  allowAutosave,
}: Props & { draftKey: string; restored?: Draft; allowAutosave: boolean }) {
  const initial: Fields = {
    name: p.name || "",
    category: p.category || "",
    condition: p.condition || "",
    description: p.description || "",
    code,
    suggested_resale:
      p.suggested_resale_cents == null
        ? ""
        : (p.suggested_resale_cents / 100).toFixed(2),
    depop_listing_url: p.depop_listing_url || "",
    dimensions: p.dimensions || "",
    weight: p.weight || "",
    specifications: p.specifications || "",
    tags: (p.tags || []).join(", "),
    ...Object.fromEntries(
      Object.entries(p.attributes || {}).map(([name, value]) => [
        "attribute_" + name,
        String(value),
      ]),
    ),
  };
  const [fields, setFields] = useState<Fields>(restored?.fields || initial),
    [media, setMedia] = useState<ProductMedia[]>(
      () =>
        restored?.media.map((item) => ({
          ...item,
          url:
            initialMedia.find((current) => current.path === item.path)?.url ||
            item.url,
        })) || initialMedia,
    ),
    [checkpoint, setCheckpoint] = useState(restored?.checkpoint),
    [categoryRevision, setCategoryRevision] = useState(0),
    [preview, setPreview] = useState(false),
    [dirty, setDirty] = useState(!!restored),
    [savedAt, setSavedAt] = useState(""),
    [pendingPhoto, setPendingPhoto] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [storageWarning, setStorageWarning] = useState("");
  const disposed = useRef(false),
    saved = useRef(false),
    latest = useRef<Draft>({ fields, media, checkpoint });
  latest.current = { fields, media, checkpoint };
  const changed = (name: string, value: string) => {
    setFields((current) => ({ ...current, [name]: value }));
    setDirty(true);
  };
  useEffect(() => {
    disposed.current = false;
    return () => {
      disposed.current = true;
    };
  }, []);
  useEffect(() => {
    if (!dirty || !allowAutosave || saved.current) return;
    const timer = setTimeout(() => {
      void writeDraft(draftKey, latest.current)
        .then(() => {
          if (!disposed.current) setSavedAt(new Date().toLocaleTimeString());
        })
        .catch(() => {
          if (!disposed.current)
            setStorageWarning(
              "This device could not save a draft. Keep this form open until you save the product.",
            );
        });
    }, 500);
    return () => clearTimeout(timer);
  }, [fields, media, checkpoint, dirty, allowAutosave, draftKey]);
  useEffect(() => {
    if (!dirty) return;
    const leave = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", leave);
    return () => window.removeEventListener("beforeunload", leave);
  }, [dirty]);
  const duplicates = similarProducts(fields.name, products, p.id),
    suggestion = suggestCategory(fields.name, productCategories(categories));
  const input = (
    name: string,
    label: string,
    options: {
      maxLength?: number;
      type?: string;
      placeholder?: string;
      required?: boolean;
    } = {},
  ) => (
    <Field label={label}>
      <input
        name={name}
        value={fields[name] || ""}
        onChange={(event) => changed(name, event.target.value)}
        maxLength={options.maxLength || 160}
        type={options.type || "text"}
        placeholder={options.placeholder}
        required={options.required}
      />
    </Field>
  );
  const attributes = fields.category.toLowerCase().includes("watch")
    ? ["movement", "material", "color", "finish"]
    : fields.category.toLowerCase().includes("belt")
      ? ["length", "width", "material", "closure"]
      : ["size", "material", "color"];
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        if (busy || pendingPhoto) return;
        setBusy(true);
        onBusy(true);
        setError("");
        try {
          await onSave(
            {
              ...fields,
              ...(checkpoint
                ? {
                    __saved_product_id: checkpoint.id,
                    __saved_product_name: checkpoint.name,
                  }
                : {}),
            },
            media,
            async (identity) => {
              setCheckpoint(identity);
              latest.current = { fields, media, checkpoint: identity };
              try {
                await writeDraft(draftKey, latest.current);
              } catch {
                setStorageWarning(
                  "Keep this form open if saving a photo fails. Draft recovery is unavailable on this device.",
                );
              }
            },
          );
          saved.current = true;
          setDirty(false);
          await removeDraft(draftKey).catch(() => {});
        } catch (failure) {
          setError(
            failure && typeof failure === "object" && "message" in failure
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
          Add the details once. Your catalog, shipping and Depop Tools use the
          same product.
        </p>
        <div className="product-editor-section">
          <h3>Product basics</h3>
          {input("name", "Product name", {
            required: true,
            placeholder: "What are you selling?",
          })}
          {duplicates.length > 0 && (
            <div className="info" role="status">
              <strong>
                Possible existing product{duplicates.length > 1 ? "s" : ""}
              </strong>
              <p>{duplicates.map((match) => match.product.name).join(" | ")}</p>
              <small>
                Check the catalog before creating another copy. This does not
                block saving.
              </small>
            </div>
          )}
          {suggestion && suggestion !== fields.category && (
            <button
              type="button"
              className="secondary small"
              onClick={() => {
                changed("category", suggestion);
                setCategoryRevision((value) => value + 1);
              }}
            >
              Use suggested category: {suggestion}
            </button>
          )}
          <ProductCategoryField
            key={categoryRevision}
            categories={categories}
            current={fields.category}
            onValueChange={(value) => changed("category", value)}
          />
          <Field label="Condition">
            <select
              name="condition"
              value={fields.condition}
              onChange={(event) => changed("condition", event.target.value)}
            >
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
                fields.condition,
              ).map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </Field>
          <Field label="Description">
            <textarea
              name="description"
              value={fields.description}
              onChange={(event) => changed("description", event.target.value)}
              maxLength={10000}
              rows={4}
            />
          </Field>
          {input("tags", "Tags (optional)", {
            maxLength: 800,
            placeholder: "e.g. gold, vintage, bestseller - separated by commas",
          })}
        </div>
        <div className="product-editor-section">
          <h3>Code, price &amp; listing</h3>
          <Field label="Item code">
            <input
              name="code"
              value={checkpoint?.code || fields.code}
              onChange={(event) => changed("code", event.target.value)}
              readOnly={!!code || !!checkpoint}
              maxLength={7}
              placeholder={fields.category ? nextProductCode(fields.category,codes) || 'Enter an available code' : 'Select a category first'}
            />
            {!code && !checkpoint && <small className="field-help">{fields.category ? `Next ${fields.category.toLowerCase()} code: ${nextProductCode(fields.category,codes) || 'number range is full'}. Leave blank to assign the next available code when saving.` : 'Choose a category to see its next item code.'}</small>}
          </Field>
          <Field label="Suggested resale price (optional)">
            <input
              name="suggested_resale"
              type="number"
              value={fields.suggested_resale}
              onChange={(event) =>
                changed("suggested_resale", event.target.value)
              }
              min="0"
              max="9999999.99"
              step=".01"
              placeholder="Leave blank if unknown"
            />
          </Field>
          {input("depop_listing_url", "Depop listing URL (optional)", {
            type: "url",
            maxLength: 500,
            placeholder: "https://www.depop.com/products/...",
          })}
        </div>
        <details
          className="product-editor-extra"
          open={!!(p.dimensions || p.weight || p.specifications)}
        >
          <summary>More details (optional)</summary>
          {attributes.map((name) => (
            <div key={name}>
              {input(
                "attribute_" + name,
                name[0].toUpperCase() + name.slice(1),
              )}
            </div>
          ))}
          {input("dimensions", "Dimensions", { maxLength: 400 })}
          {input("weight", "Weight", { maxLength: 100 })}
          <Field label="Specifications">
            <textarea
              name="specifications"
              value={fields.specifications}
              onChange={(event) =>
                changed("specifications", event.target.value)
              }
              maxLength={10000}
              rows={3}
            />
          </Field>
        </details>
        <ProductPhotos
          value={media}
          onChange={(value) => {
            setMedia(value);
            setDirty(true);
          }}
          onPendingChange={setPendingPhoto}
        />
        <button
          type="button"
          className="secondary"
          onClick={() => setPreview((current) => !current)}
        >
          {preview ? "Hide seller preview" : "Preview as seller"}
        </button>
        {preview && (
          <section className="product-seller-preview">
            <h3>{fields.name || "Untitled product"}</h3>
            <p>
              {fields.category} {fields.condition && " | " + fields.condition}
            </p>
            <p className="prewrap">
              {fields.description || "No description provided."}
            </p>
            <div className="product-tags">
              {fields.tags
                .split(",")
                .filter((value) => value.trim())
                .map((tag, index) => (
                  <span key={index}>{tag.trim()}</span>
                ))}
            </div>
            {fields.suggested_resale && (
              <p>
                Suggested resale: ${Number(fields.suggested_resale).toFixed(2)}
              </p>
            )}
          </section>
        )}
        {error && (
          <p role="alert" className="listing-photo-error">
            {error}
          </p>
        )}
        {storageWarning && (
          <p role="status" className="muted">
            {storageWarning}
          </p>
        )}
        <p className="field-help" role="status">
          {savedAt
            ? `Draft saved on this device at ${savedAt}. Drafts expire after 14 days.`
            : "Unfinished details and added photos are saved on this device."}
        </p>
        <div className="form-actions">
          <button
            type="button"
            onClick={async () => {
              await writeDraft(draftKey, latest.current)
                .then(() => setSavedAt(new Date().toLocaleTimeString()))
                .catch(() =>
                  setStorageWarning("Draft could not be saved on this device."),
                );
            }}
          >
            Save draft
          </button>
          <button
            className="primary"
            type="submit"
            disabled={busy || pendingPhoto}
          >
            {busy ? "Saving product & photos..." : "Save product"}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
