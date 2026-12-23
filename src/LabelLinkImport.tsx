import { useEffect, useRef, useState } from "react";
import { db } from "./api";
import { isPDF, labelFilename, MAX_LABEL_BYTES, vintedLabelURL } from "./labelLink";
export default function LabelLinkImport({ disabled, onFile, onBusyChange }: {
  disabled: boolean; onFile: (file: File) => void; onBusyChange: (busy: boolean) => void;
}) {
  const [link, setLink] = useState(""), [busy, setBusy] = useState(false), [message, setMessage] = useState(""), [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => { controller.current?.abort(); onBusyChange(false); }, [onBusyChange]);
  async function load() {
    if (busy || disabled) return;
    setError(""); setMessage("");
    let url: URL;
    try { url = vintedLabelURL(link); } catch (failure) { setError((failure as Error).message); return; }
    const abort = new AbortController(); controller.current = abort; setBusy(true); onBusyChange(true);
    try {
      if (!db) throw new Error("Sign in to import a label link.");
      const { data, error: sessionError } = await db.auth.getSession();
      if (sessionError || !data.session) throw new Error("Sign in again to import a label link.");
      const response = await fetch("/api/label-link", {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + data.session.access_token, apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
        body: JSON.stringify({ url: url.href }), signal: abort.signal, cache: "no-store",
      });
      if (!response.ok) {
        let detail = "Could not import the label. Try again or copy a fresh link from Vinted.";
        try { const result = await response.json(); if (typeof result.error === "string") detail = result.error; } catch {}
        throw new Error(detail);
      }
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.byteLength > MAX_LABEL_BYTES || !isPDF(bytes)) throw new Error("Choose a PDF label up to 10 MB.");
      if (abort.signal.aborted) return;
      onFile(new File([bytes], labelFilename(response.headers.get("Content-Disposition")), { type: "application/pdf" }));
      setLink(""); setMessage("Label imported and ready. No separate file upload is needed. Preview and crop it below, then continue.");
    } catch (failure) { if (!abort.signal.aborted) setError((failure as Error).message); }
    finally { if (controller.current === abort) { controller.current = null; setBusy(false); onBusyChange(false); } }
  }
  return <div className="label-link-import">
    <label className="field"><span>Or paste a Vinted label link</span><input type="url" value={link} onChange={event => { setLink(event.target.value); setError(""); setMessage(""); }} placeholder="https://svc-shipping-labels…" autoCapitalize="off" autoComplete="off" spellCheck={false} disabled={disabled || busy} /></label>
    <div className="controls"><button type="button" onClick={() => void load()} disabled={disabled || busy || !link.trim()}>{busy ? "Importing PDF…" : "Import PDF from link"}</button>{busy && <button type="button" className="secondary" onClick={() => { controller.current?.abort(); setMessage("Import canceled."); }}>Cancel</button>}</div>
    <p className="muted">Paste the full direct PDF link copied from Vinted. Importing adds the PDF directly to this submission; you do not need to choose a file too. Links can expire.</p>
    {message && <p role="status">{message}</p>}{error && <p className="error" role="alert">{error}</p>}
  </div>;
}
