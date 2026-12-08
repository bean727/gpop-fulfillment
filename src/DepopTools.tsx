import { useEffect, useMemo, useRef, useState } from "react";
import { matchedLabelFiles } from "./labelBridge";
import { useTheme } from "./Theme";
import SubmittedLabels from "./SubmittedLabels";
import type { LabelImportResult, SubmittedLabelFile } from "./SubmittedLabels";
import type { Row } from "./domain";
import { catalogNames, catalogNameChanges } from "./catalog";
import type { CatalogNameChange } from "./catalog";

export default function DepopTools({
  seller,
  onLabels,
  labels,
  orders,
  profiles,
  products,
  catalogCodes,
  onCatalogRename,
}: {
  seller: boolean;
  onLabels: (files: File[]) => void;
  labels: Row[];
  orders: Row[];
  profiles: Row[];
  products: Row[];
  catalogCodes: Row[];
  onCatalogRename: (
    changes: CatalogNameChange[],
  ) => Promise<Record<string, string>>;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const names = useMemo(
    () => catalogNames(products, catalogCodes),
    [products, catalogCodes],
  );
  const namesRef = useRef(names);
  namesRef.current = names;
  const renameRef = useRef(onCatalogRename);
  renameRef.current = onCatalogRename;
  const sendCatalog = () =>
    frame.current?.contentWindow?.postMessage(
      {
        type: "gpop:catalog",
        names: namesRef.current,
        editable: !seller && Object.keys(namesRef.current).length > 0,
      },
      "*",
    );
  const { theme } = useTheme();
  const initialTheme = useRef(theme);
  const currentTheme = useRef(theme);
  currentTheme.current = theme;
  const sendTheme = () =>
    frame.current?.contentWindow?.postMessage(
      { type: "gpop:theme", theme: currentTheme.current },
      "*",
    );
  const [height, setHeight] = useState(1000);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const pendingImport = useRef<{
    id: string;
    resolve: (result: LabelImportResult) => void;
    reject: (error: Error) => void;
    timer: ReturnType<typeof setTimeout>;
  } | null>(null);
  const importSubmitted = (files: SubmittedLabelFile[]) =>
    new Promise<LabelImportResult>((resolve, reject) => {
      if (!frame.current?.contentWindow || !ready || pendingImport.current) {
        reject(
          new Error(
            "Wait for the matcher to finish its current task, then try again.",
          ),
        );
        return;
      }
      const id = crypto.randomUUID();
      const timer = setTimeout(() => {
        pendingImport.current = null;
        reject(
          new Error(
            "The matcher is taking longer than expected. Check its progress before trying again.",
          ),
        );
      }, 600000);
      pendingImport.current = { id, resolve, reject, timer };
      try {
        frame.current.contentWindow.postMessage(
          { type: "gpop:import-submitted", id, files },
          "*",
          files.map((file) => file.buffer),
        );
      } catch (failure) {
        clearTimeout(timer);
        pendingImport.current = null;
        reject(
          failure instanceof Error
            ? failure
            : new Error("Could not send the selected labels to the matcher."),
        );
      }
    });
  useEffect(
    () => () => {
      if (pendingImport.current) {
        clearTimeout(pendingImport.current.timer);
        pendingImport.current.reject(
          new Error("The matcher was closed before the import finished."),
        );
        pendingImport.current = null;
      }
    },
    [],
  );
  const callback = useRef(onLabels);
  callback.current = onLabels;
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (
        event.source !== frame.current?.contentWindow ||
        event.origin !== "null"
      )
        return;
      const message = event.data;
      if (message?.type === "gpop:theme-ready") {
        setReady(true);
        sendTheme();
        sendCatalog();
      }
      if (
        message?.type === "gpop:catalog-edit" &&
        typeof message.id === "string"
      ) {
        void (async () => {
          try {
            if (seller)
              throw new Error(
                "Administrator access is required to change product names.",
              );
            const changes = catalogNameChanges(
              message.names,
              message.expectedNames,
              namesRef.current,
            );
            const saved = await renameRef.current(changes);
            frame.current?.contentWindow?.postMessage(
              { type: "gpop:catalog-saved", id: message.id, names: saved },
              "*",
            );
          } catch (failure) {
            frame.current?.contentWindow?.postMessage(
              {
                type: "gpop:catalog-saved",
                id: message.id,
                error:
                  failure instanceof Error
                    ? failure.message
                    : "Could not save product names.",
              },
              "*",
            );
          }
        })();
      }
      if (
        message?.type === "gpop:submitted-imported" &&
        pendingImport.current &&
        message.id === pendingImport.current.id
      ) {
        const pending = pendingImport.current!;
        pendingImport.current = null;
        clearTimeout(pending.timer);
        if (typeof message.error === "string")
          pending.reject(new Error(message.error));
        else if (
          Number.isSafeInteger(message.added) &&
          message.added >= 0 &&
          Array.isArray(message.issues)
        )
          pending.resolve({
            added: message.added,
            issues: message.issues.filter(
              (issue: unknown) => typeof issue === "string",
            ),
          });
        else
          pending.reject(
            new Error("The matcher returned an unreadable import result."),
          );
      }
      if (
        message?.type === "gpop:tools-height" &&
        Number.isFinite(message.height) &&
        message.height > 0
      )
        setHeight(Math.max(600, Math.min(6000, message.height + 24)));
      if (message?.type === "gpop:matched-labels" && seller) {
        try {
          callback.current(matchedLabelFiles(message.files));
          setError("");
        } catch (failure) {
          setError(
            failure instanceof Error
              ? failure.message
              : "Could not prepare labels.",
          );
        }
      }
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [seller]);
  useEffect(sendTheme, [theme]);
  useEffect(sendCatalog, [names, seller]);
  return (
    <section className="depop-tools">
      <p className="info">
        Import your Depop sales CSV and shipping PDFs, review the matches, then
        {seller
          ? " send confirmed labels into fulfillment or download them."
          : " download or print your labels."}{" "}
        The Box Label Printer is included in the second tab. Imported files are
        processed in this browser. Keep this tab open while preparing labels.
      </p>
      {error && (
        <p className="info" role="alert">
          {error}
        </p>
      )}
      <SubmittedLabels
        labels={labels}
        orders={orders}
        profiles={profiles}
        ready={ready}
        onImport={importSubmitted}
      />
      <iframe
        ref={frame}
        title="Depop shipping matcher and box label printer"
        src={`/depop-tools/index.html?fulfillment=${seller ? "1" : "0"}&theme=${initialTheme.current}`}
        onLoad={sendTheme}
        sandbox="allow-scripts allow-downloads allow-popups allow-popups-to-escape-sandbox allow-modals"
        style={{ height }}
      />
    </section>
  );
}
