import { useEffect, useRef, useState } from "react";
import { sharedDraftId, sharedLabelRequest } from "./labelShare";
import { validLabel } from "./domain";
export default function SharedLabelReceiver({
  userId,
  onReady,
}: {
  userId: string;
  onReady: (file: File, id: string) => void;
}) {
  const id = sharedDraftId(),
    ready = useRef(onReady);
  ready.current = onReady;
  const [error, setError] = useState(""),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!id) return;
    const abort = new AbortController();
    let current = true;
    setError("");
    void (async () => {
      const response = await sharedLabelRequest("claim", id, abort.signal),
        blob = await response.blob();
      const name = decodeURIComponent(
        response.headers.get("X-Label-Name") || "Shared%20label.pdf",
      );
      const file = new File([blob], name, { type: blob.type });
      if (!validLabel(file))
        throw Error("This shared file is not a PDF, PNG or JPG up to 10 MB.");
      if (!current) return;
      const url = new URL(location.href);
      url.searchParams.delete("sharedLabel");
      history.replaceState(null, "", url.pathname + url.search + url.hash);
      ready.current(file, id);
      // Only discard after the complete file has arrived in this account's upload form.
      void sharedLabelRequest("discard", id).catch(() => {});
    })().catch((e) => {
      if (current) setError(e.message);
    });
    return () => {
      current = false;
      abort.abort();
    };
  }, [id, userId, retry]);
  if (!id) return null;
  return (
    <section className="panel padded" role="status">
      <h3>Shared shipping label</h3>
      {error ? (
        <>
          <p className="form-error" role="alert">
            {error}
          </p>
          <button
            type="button"
            className="secondary"
            onClick={() => setRetry((n) => n + 1)}
          >
            Try again
          </button>
          <p>
            Use the account that created the shortcut’s sharing key. Switch
            accounts from your profile menu if needed.
          </p>
        </>
      ) : (
        <p>Opening your label in the upload section…</p>
      )}
    </section>
  );
}
