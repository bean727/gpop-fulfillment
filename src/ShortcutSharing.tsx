import { useEffect, useState } from "react";
import { db } from "./api";
import { shareEndpoint } from "./labelShare";
export default function ShortcutSharing() {
  const [enabled, setEnabled] = useState(false),
    [expires, setExpires] = useState(""),
    [key, setKey] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [available, setAvailable] = useState(false);
  useEffect(() => {
    let current = true;
    if (!db) return;
    void Promise.resolve(db.rpc("label_share_settings", { action: "status" }))
      .then(async ({ data, error }) => {
        if (!current) return;
        if (error) {
          setError(
            "iPhone label sharing is not activated yet. Ask your administrator to finish setup.",
          );
          return;
        }
        const probe = await fetch(shareEndpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          },
          body: "{}",
        });
        const readiness = await probe.json();
        if (!current) return;
        if (
          typeof readiness.error !== "string" ||
          !readiness.error.startsWith("Set your sharing key")
        ) {
          setError(
            "iPhone label sharing is not activated yet. Ask your administrator to finish setup.",
          );
          return;
        }
        setAvailable(true);
        setEnabled(data.enabled);
        setExpires(data.expires_at || "");
      })
      .catch(() => {
        if (current)
          setError(
            "Could not check iPhone sharing. Reopen Settings to try again.",
          );
      });
    return () => {
      current = false;
    };
  }, []);
  async function change(action: "enable" | "disable") {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { data, error } = await db!.rpc("label_share_settings", { action });
      if (error) throw error;
      setKey(data.key || "");
      setEnabled(action === "enable");
      setExpires(data.expires_at || "");
      setNotice(
        action === "enable"
          ? "Copy this key into your own shortcut. It is shown only until you leave this page."
          : "Sharing disabled. The old shortcut key no longer works.",
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setNotice(label + " copied.");
    } catch {
      setNotice("Select and copy the " + label.toLowerCase() + " below.");
    }
  }
  return (
    <section className="panel padded shortcut-sharing">
      <h3>iPhone label sharing</h3>
      <p>
        Share a PDF or photo from your iPhone directly to GPOP’s label-upload
        section using Apple Shortcuts. No App Store app is required.
      </p>
      <p>
        {enabled
          ? "Sharing is enabled" +
            (expires
              ? " until " + new Date(expires).toLocaleDateString()
              : "") +
            "."
          : "Sharing is off."}{" "}
        This key can only send temporary label drafts. You still review the item
        and submit in GPOP.
      </p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      <div className="button-row">
        {!enabled ? (
          <button
            className="primary"
            type="button"
            disabled={busy || !available}
            onClick={() => void change("enable")}
          >
            Enable iPhone sharing
          </button>
        ) : (
          <button
            className="secondary"
            type="button"
            disabled={busy}
            onClick={() => void change("disable")}
          >
            Disable iPhone sharing
          </button>
        )}
      </div>
      {enabled && !key && (
        <p>
          To replace a lost key, disable sharing, then enable it again and
          update your shortcut.
        </p>
      )}
      {key && (
        <label className="field">
          Your private sharing key
          <input
            readOnly
            value={key}
            autoComplete="off"
            spellCheck={false}
            aria-label="Your private sharing key"
          />
          <button
            type="button"
            className="secondary"
            onClick={() => void copy(key, "Sharing key")}
          >
            Copy sharing key
          </button>
          <small>
            Use this in your own shortcut. Do not share a shortcut containing
            your key with other sellers.
          </small>
        </label>
      )}
      <details>
        <summary>Set up “Send label to GPOP” on your iPhone</summary>
        <ol className="shortcut-steps">
          <li>
            Open Apple <strong>Shortcuts</strong>, tap <strong>+</strong>, and
            name it <strong>Send label to GPOP</strong>.
          </li>
          <li>
            Open shortcut details and turn on{" "}
            <strong>Show in Share Sheet</strong>. Accept{" "}
            <strong>Files, PDFs and Images</strong>. Set “If there’s no input”
            to <strong>Stop and Respond</strong>. Share one label at a time.
          </li>
          <li>
            Add <strong>Set Variable</strong>: name it{" "}
            <strong>LabelFile</strong>, with <strong>Shortcut Input</strong> as
            the value.
          </li>
          <li>
            For Photos support: add <strong>Get Type</strong> of{" "}
            <strong>LabelFile</strong>, then <strong>If</strong> Type is{" "}
            <strong>Image</strong>. Inside If, add{" "}
            <strong>Convert Image</strong> → <strong>JPEG</strong> (quality
            100%), then <strong>Set Variable LabelFile</strong> to{" "}
            <strong>Converted Image</strong>. Leave Otherwise empty and end If.
            PDF files stay unchanged.
          </li>
          <li>
            Add <strong>Get Details of Files</strong> → <strong>Name</strong>,
            using <strong>LabelFile</strong>.
          </li>
          <li>
            Add <strong>Base64 Encode</strong> using <strong>LabelFile</strong>.
            Expand its options and set <strong>Line Breaks: None</strong>.
          </li>
          <li>
            Add <strong>URL</strong> and paste this upload address:
            <input
              readOnly
              value={shareEndpoint}
              aria-label="Shortcut upload address"
            />
            <button
              className="secondary"
              type="button"
              onClick={() => void copy(shareEndpoint, "Upload address")}
            >
              Copy upload address
            </button>
          </li>
          <li>
            Add <strong>Get Contents of URL</strong>. Use the URL from the
            previous action, choose <strong>POST</strong>, and set Request Body
            to <strong>JSON</strong>. Add three Text fields:
            <ul>
              <li>
                <strong>key</strong>: paste your private sharing key from above.
              </li>
              <li>
                <strong>name</strong>: choose the <strong>Name</strong> variable
                from Get Details of Files.
              </li>
              <li>
                <strong>data</strong>: choose the{" "}
                <strong>Base64 Encoded</strong> variable.
              </li>
            </ul>
          </li>
          <li>
            Add <strong>Get Dictionary Value</strong> for <strong>url</strong>{" "}
            from <strong>Contents of URL</strong>.
          </li>
          <li>
            Add <strong>If</strong> Dictionary Value{" "}
            <strong>has any value</strong>. Inside If, add{" "}
            <strong>Open URLs</strong> with Dictionary Value. In Otherwise, add{" "}
            <strong>Show Result</strong> with Contents of URL so upload errors
            are visible. End If.
          </li>
          <li>
            Test it: open a label → <strong>Share</strong> →{" "}
            <strong>Send label to GPOP</strong>. Sign in to this seller account
            if asked. Your label opens in <strong>Submit Shipping Label</strong>
            ; select the item, crop if needed, and submit.
          </li>
        </ol>
        <p>
          Limits: PDF, PNG or JPG up to 10 MB; 60 shared labels per day; 20
          pending drafts. Draft links expire after 24 hours. The temporary
          server copy is removed after the file opens successfully. Refreshing
          or closing the page before submitting can require sharing it again.
        </p>
      </details>
    </section>
  );
}
