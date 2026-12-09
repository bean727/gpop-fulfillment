import { useEffect, useState } from "react";
import { Crop, RotateCcw } from "lucide-react";
import { cropShippingLabel, labelCropWarning } from "./labelCropping";
export default function ShippingLabelEditor({
  file,
  original,
  onChange,
}: {
  file: File;
  original: File;
  onChange: (file: File) => void;
}) {
  const [warning, setWarning] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [checking, setChecking] = useState(true);
  useEffect(() => {
    let current = true;
    setChecking(true);
    setError("");
    void labelCropWarning(file)
      .then((value) => {
        if (current) setWarning(value);
      })
      .catch(() => {
        if (current)
          setWarning(
            "The crop could not be checked automatically. Review this label before submitting.",
          );
      })
      .finally(() => {
        if (current) setChecking(false);
      });
    return () => {
      current = false;
    };
  }, [file]);
  return (
    <div className="shipping-label-editor">
      {checking && <small role="status">Checking label crop…</small>}
      {warning && (
        <p className="crop-warning" role="status">
          <strong>Review label crop</strong>
          {warning}
        </p>
      )}
      <div className="button-row">
        <button
          type="button"
          className="secondary"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError("");
            try {
              const cropped = await cropShippingLabel(file);
              if (cropped) onChange(cropped);
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <Crop size={16} />
          {busy ? "Opening crop…" : "Crop label"}
        </button>
        {file !== original && (
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={() => onChange(original)}
          >
            <RotateCcw size={16} />
            Restore original
          </button>
        )}
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
