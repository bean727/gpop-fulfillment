import { useEffect, useState } from "react";
import ListingPhoto from "./ListingPhoto";
import { moveEntry } from "./productImprovements";
import { prepareProductPhoto } from "./productPhotoProcessing";
export type ProductMedia = {
  id: string;
  path?: string;
  url?: string;
  file?: File;
  original?: File;
};
function Photo({
  item,
  index,
  count,
  onMove,
  onEdit,
  onRemove,
  onDrag,
}: {
  item: ProductMedia;
  index: number;
  count: number;
  onMove: (to: number) => void;
  onEdit: () => void;
  onRemove: () => void;
  onDrag: (event: React.DragEvent) => void;
}) {
  const [preview, setPreview] = useState(item.url || "");
  useEffect(() => {
    if (!item.file) {
      setPreview(item.url || "");
      return;
    }
    const url = URL.createObjectURL(item.file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [item.file, item.url]);
  return (
    <div draggable onDragStart={onDrag} className="product-photo-tile">
      <img src={preview} alt={`Product photo ${index + 1}`} />
      {index === 0 && <small className="photo-cover">Cover photo</small>}
      <div className="photo-tile-actions">
        <button
          type="button"
          onClick={() => onMove(index - 1)}
          disabled={!index}
          aria-label={`Move photo ${index + 1} earlier`}
        >
          ←
        </button>
        <button
          type="button"
          onClick={() => onMove(index + 1)}
          disabled={index === count - 1}
          aria-label={`Move photo ${index + 1} later`}
        >
          →
        </button>
      </div>
      <button type="button" onClick={onEdit}>
        Edit crop
      </button>
      <button type="button" onClick={onRemove}>
        Remove
      </button>
    </div>
  );
}
export default function ProductPhotos({
  value,
  onChange,
  onPendingChange,
}: {
  value: ProductMedia[];
  onChange: (photos: ProductMedia[]) => void;
  onPendingChange: (pending: boolean) => void;
}) {
  const [queue, setQueue] = useState<File[]>([]),
    [editing, setEditing] = useState<string | null>(null),
    [selected, setSelected] = useState<File>(),
    [revision, setRevision] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    onPendingChange(busy || !!selected || queue.length > 0);
  }, [busy, selected, queue.length, onPendingChange]);
  const choose = (files: File[]) => {
    if (!files.length) return;
    if (files.length + value.length + queue.length > 50) {
      setError("Use up to 50 photos per product.");
      return;
    }
    setError("");
    setQueue((current) => [...current, ...files]);
  };
  useEffect(() => {
    if (selected || busy || !queue.length) return;
    let active = true;
    setBusy(true);
    setEditing(null);
    void prepareProductPhoto(queue[0])
      .then((file) => {
        if (active) {
          setBusy(false);
          setQueue((current) => current.slice(1));
          setSelected(file);
          setRevision((current) => current + 1);
        }
      })
      .catch((failure) => {
        if (active) {
          setBusy(false);
          setQueue((current) => current.slice(1));
          setError(
            failure instanceof Error
              ? failure.message
              : "This photo could not be opened.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [queue[0], selected]);
  const edit = async (item: ProductMedia) => {
    if (selected || queue.length || busy) return;
    setBusy(true);
    setError("");
    try {
      const source =
        item.original ||
        item.file ||
        (await (async () => {
          if (!item.url) throw new Error("Refresh before editing this photo.");
          const response = await fetch(item.url);
          if (!response.ok)
            throw new Error(
              "The photo could not be opened. Refresh and try again.",
            );
          return new File(
            [await response.blob()],
            item.path?.split("/").pop() || "product-photo.jpg",
            { type: response.headers.get("Content-Type") || "image/jpeg" },
          );
        })());
      setSelected(source);
      setEditing(item.id);
      setRevision((current) => current + 1);
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Could not open photo.",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <section
      className="product-editor-section product-photos"
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes("Files")) event.preventDefault();
      }}
      onDrop={(event) => {
        if (event.dataTransfer.files.length) {
          event.preventDefault();
          choose([...event.dataTransfer.files]);
        }
      }}
    >
      <h3>Photos</h3>
      <p className="field-help">
        The first photo is your cover. Drag photos to reorder them, or use the
        arrow buttons. Large photos are optimized on this device.
      </p>
      <div className="product-photo-drafts">
        {value.map((item, index) => (
          <div
            key={item.id}
            onDragOver={(event) => {
              if (event.dataTransfer.types.includes("application/gpop-photo"))
                event.preventDefault();
            }}
            onDrop={(event) => {
              const from = Number(
                event.dataTransfer.getData("application/gpop-photo"),
              );
              if (
                event.dataTransfer.types.includes("application/gpop-photo") &&
                Number.isInteger(from)
              ) {
                event.preventDefault();
                event.stopPropagation();
                onChange(moveEntry(value, from, index));
              }
            }}
          >
            <Photo
              item={item}
              index={index}
              count={value.length}
              onMove={(to) => onChange(moveEntry(value, index, to))}
              onEdit={() => void edit(item)}
              onRemove={() =>
                onChange(value.filter((photo) => photo.id !== item.id))
              }
              onDrag={(event) => {
                event.dataTransfer.setData(
                  "application/gpop-photo",
                  String(index),
                );
                event.dataTransfer.effectAllowed = "move";
              }}
            />
          </div>
        ))}
      </div>
      {busy && <p role="status">Preparing photo…</p>}
      <ListingPhoto
        key={revision}
        initialFile={selected}
        staged
        onFiles={choose}
        onUpload={async (prepare) => {
          const file = await prepare();
          if (file.size > 10 * 1024 * 1024)
            throw new Error("Photos must be 10 MB or smaller.");
          if (editing)
            onChange(
              value.map((item) =>
                item.id === editing
                  ? { ...item, file, original: selected }
                  : item,
              ),
            );
          else
            onChange([
              ...value,
              { id: crypto.randomUUID(), file, original: selected },
            ]);
          setSelected(undefined);
          setEditing(null);
          setRevision((current) => current + 1);
        }}
      />
      {(selected || queue.length > 0) && (
        <div className="button-row">
          <p className="muted">
            {queue.length
              ? `${queue.length} more photo(s) waiting for review.`
              : "Add this crop or keep the uncropped photo before saving."}
          </p>
          <button
            type="button"
            onClick={() => {
              setSelected(undefined);
              setEditing(null);
              setRevision((current) => current + 1);
            }}
          >
            Skip current photo
          </button>
          <button
            type="button"
            onClick={() => {
              setQueue([]);
              setSelected(undefined);
              setEditing(null);
              setRevision((current) => current + 1);
            }}
          >
            Cancel photo editing
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="listing-photo-error">
          {error}
        </p>
      )}
    </section>
  );
}
