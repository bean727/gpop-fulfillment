import { useEffect, useState } from "react";
import { db } from "./api";
import type { Row } from "./domain";
import { productAssetURLs } from "./productAssets";
export default function ProductHistory({ product }: { product: Row }) {
  const [revisions, setRevisions] = useState<Row[]>([]),
    [selected, setSelected] = useState<Row | null>(null),
    [urls, setUrls] = useState<Record<string, string>>({}),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    void (async () => {
      const { data, error } = await db!
        .from("product_revisions")
        .select("*")
        .eq("product_id", product.id)
        .order("created_at", { ascending: false })
        .limit(20);
      if (active) {
        if (error) setError(error.message);
        else setRevisions(data || []);
        setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [product.id]);
  useEffect(() => {
    let active = true;
    setUrls({});
    if (selected)
      void productAssetURLs(
        selected.photos.map((photo: Row) => photo.path),
        async (paths) => {
          const { data, error } = await db!.storage
            .from("product-assets")
            .createSignedUrls(paths, 600);
          if (error) throw error;
          return Object.fromEntries(
            (data || [])
              .filter((item) => item.path && item.signedUrl)
              .map((item) => [item.path!, item.signedUrl!]),
          );
        },
      )
        .then((value) => {
          if (active) setUrls(value);
        })
        .catch(() => {
          if (active)
            setError("Some historical photos are no longer available.");
        });
    return () => {
      active = false;
    };
  }, [selected]);
  return (
    <>
      <p>
        The latest 20 saved versions are retained. Opening history does not
        change the product.
      </p>
      {loading && <p role="status">Loading history…</p>}
      {error && <p role="alert">{error}</p>}
      <div className="product-history-list">
        {revisions.map((revision) => (
          <button
            type="button"
            className="secondary"
            key={revision.id}
            onClick={() => setSelected(revision)}
          >
            {new Date(revision.created_at).toLocaleString()} —{" "}
            {revision.fields.name} ({revision.photos.length} photos)
          </button>
        ))}
      </div>
      {!loading && !revisions.length && !error && (
        <p>No previous versions recorded yet. Future edits will appear here.</p>
      )}
      {selected && (
        <section className="product-seller-preview">
          <h3>{selected.fields.name}</h3>
          <p>
            {selected.fields.category} · {selected.fields.condition}
          </p>
          <p className="prewrap">{selected.fields.description}</p>
          <p className="prewrap">{selected.fields.specifications}</p>
          <div className="product-photo-drafts">
            {selected.photos.map((photo: Row) => (
              <img
                src={urls[photo.path]}
                key={photo.path}
                alt="Previous product photo"
              />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
