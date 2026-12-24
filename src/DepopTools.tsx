import { useEffect, useMemo, useRef, useState } from "react";
import { usePageScrollLock } from "./pageScroll";
import { db } from "./api";
import { matchedLabelFiles } from "./labelBridge";
import { useTheme } from "./Theme";
import {useComfort} from './deviceConvenience';
import SubmittedLabels from "./SubmittedLabels";
import type { LabelImportResult, SubmittedLabelFile } from "./SubmittedLabels";
import type { Row } from "./domain";
import { catalogNames, catalogNameChanges, catalogAliases, catalogListings, catalogEntries } from "./catalog";
import type { CatalogNameChange } from "./catalog";

export default function DepopTools({
  seller,
  active,
  onLabels,
  labels,
  orders,
  profiles,
  products,
  items,
  variants,
  catalogCodes,
  onCatalogRename,
  onOrdersCompleted,
  onCatalogMerge,
}: {
  seller: boolean;
  active: boolean;
  onLabels: (files: File[]) => void;
  labels: Row[];
  orders: Row[];
  profiles: Row[];
  products: Row[];
  items: Row[];
  variants: Row[];
  catalogCodes: Row[];
  onOrdersCompleted: () => Promise<void>;
  onCatalogMerge: (codes: string[]) => Promise<void>;
  onCatalogRename: (
    changes: CatalogNameChange[],
  ) => Promise<Record<string, string>>;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const completionCallback = useRef(onOrdersCompleted);
  completionCallback.current = onOrdersCompleted;
  const completing = useRef(new Set<string>());
  const importedLabels = useRef(new Set<string>());
  const [importedIds, setImportedIds] = useState<Set<string>>(new Set());
  const names = useMemo(
    () => catalogNames(products, catalogCodes),
    [products, catalogCodes],
  );
  const namesRef = useRef(names);
  namesRef.current = names;
  const renameRef = useRef(onCatalogRename);
  renameRef.current = onCatalogRename;
  const mergeRef = useRef(onCatalogMerge);
  mergeRef.current = onCatalogMerge;
  const mergeReadyRef = useRef(false);
  mergeReadyRef.current = products.some(p=>Object.hasOwn(p,"merged_into"));
  const aliasesRef = useRef(catalogAliases(products, catalogCodes));
  aliasesRef.current = catalogAliases(products, catalogCodes);
  const listingsRef=useRef(catalogListings(products,catalogCodes));listingsRef.current=catalogListings(products,catalogCodes);
  const entriesRef=useRef(catalogEntries(products,catalogCodes));entriesRef.current=catalogEntries(products,catalogCodes);
  const sendCatalog = () =>
    frame.current?.contentWindow?.postMessage(
      {
        type: "gpop:catalog",
        names: namesRef.current,
        listings:listingsRef.current,entries:entriesRef.current,
        aliases: aliasesRef.current,
        mergeReady: mergeReadyRef.current,
        editable: !seller && Object.keys(namesRef.current).length > 0,
      },
      "*",
    );
  const { theme,skin } = useTheme();
  const {value:comfort}=useComfort();
  const currentComfort=useRef(comfort);currentComfort.current=comfort;
  const initialTheme = useRef(theme);
  const currentTheme = useRef(theme);
  currentTheme.current = theme;
  const currentSkin=useRef(skin);currentSkin.current=skin;
  const sendTheme = () =>
    frame.current?.contentWindow?.postMessage(
      { type: "gpop:theme", theme: currentTheme.current,skin:currentSkin.current,comfort:{simpleVisuals:currentComfort.current.simpleVisuals,highContrast:currentComfort.current.highContrast} },
      "*",
    );
  const [height, setHeight] = useState(1000);
  const [toolsModalOpen, setToolsModalOpen] = useState(false);
  const [viewport, setViewport] = useState({
    height: window.visualViewport?.height || window.innerHeight,
    top: window.visualViewport?.offsetTop || 0,
  });
  usePageScrollLock(active && toolsModalOpen);
  useEffect(() => {
    let pending = 0;
    const send = () => {
      cancelAnimationFrame(pending);
      pending = requestAnimationFrame(() => {
        const height = Math.round(
            window.visualViewport?.height || window.innerHeight,
          ),
          top = Math.round(window.visualViewport?.offsetTop || 0);
        setViewport((old) =>
          old.height === height && old.top === top ? old : { height, top },
        );
        frame.current?.contentWindow?.postMessage(
          { type: "gpop:viewport", height },
          "*",
        );
      });
    };
    window.addEventListener("resize", send);
    window.visualViewport?.addEventListener("resize", send);
    window.visualViewport?.addEventListener("scroll", send);
    send();
    return () => {
      cancelAnimationFrame(pending);
      window.removeEventListener("resize", send);
      window.visualViewport?.removeEventListener("resize", send);
      window.visualViewport?.removeEventListener("scroll", send);
    };
  }, []);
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
      if(message?.type==='gpop:weekly-sales' && typeof message.id==='string') {
        void(async()=>{try{if(seller||!db)throw Error('Administrator access required');if(!Array.isArray(message.entries)||!message.entries.length||message.entries.length>1000)throw Error('Choose 1 to 1000 labels');const entries=await Promise.all(message.entries.map(async(entry:any)=>{if(typeof entry.key!=='string'||entry.key.length>200)throw Error('Invalid label identity');if(/^[a-f0-9]{64}$/.test(entry.key))return entry;const bytes=new TextEncoder().encode(entry.key);const key=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(v=>v.toString(16).padStart(2,'0')).join('');return {...entry,key};}));const {error}=await db.rpc('record_weekly_sales',{entries});if(error)throw error;window.dispatchEvent(new Event('gpop:weekly-sales-updated'));frame.current?.contentWindow?.postMessage({type:'gpop:weekly-sales-saved',id:message.id},'*');}catch(e){frame.current?.contentWindow?.postMessage({type:'gpop:weekly-sales-saved',id:message.id,error:(e as Error).message},'*');}})();
      }
      if (message?.type === "gpop:theme-ready") {
        setReady(true);
        sendTheme();
        sendCatalog();
        frame.current?.contentWindow?.postMessage(
          { type: "gpop:get-import-state" },
          "*",
        );
      }
      if (
        message?.type === "gpop:import-state" &&
        Array.isArray(message.ids) &&
        message.ids.every((id: unknown) => typeof id === "string")
      ) {
        const current = new Set<string>(message.ids);
        importedLabels.current = current;
        setImportedIds(current);
      }
      if (
        message?.type === "gpop:labels-exported" &&
        typeof message.id === "string" &&
        !completing.current.has(message.id)
      ) {
        completing.current.add(message.id);
        void (async () => {
          try {
            if (seller || !db)
              throw new Error(
                "Administrator access is required to complete orders.",
              );
            if (
              !Array.isArray(message.labels) ||
              !message.labels.length ||
              message.labels.length > 1000 ||
              message.labels.some(
                (label: any) =>
                  typeof label.id !== "string" ||
                  !importedLabels.current.has(label.id) ||
                  !Number.isSafeInteger(label.pages) ||
                  !Number.isSafeInteger(label.totalPages) ||
                  label.pages < 1 ||
                  label.pages > label.totalPages,
              )
            )
              throw new Error(
                "The exported GPOP labels could not be verified.",
              );
            const ids = [
              ...new Set<string>(
                message.labels
                  .filter((label: any) => label.pages === label.totalPages)
                  .map((label: any) => label.id),
              ),
            ];
            const incomplete = message.labels.filter(
              (label: any) => label.pages < label.totalPages,
            ).length;
            let result = { completed: 0, already_completed: 0, skipped: 0 };
            if (ids.length) {
              const { data, error } = await db.rpc(
                "complete_exported_fulfillment",
                { label_ids: ids },
              );
              if (error) throw error;
              result = data;
              await completionCallback.current();
            }
            frame.current?.contentWindow?.postMessage(
              {
                type: "gpop:orders-completed",
                id: message.id,
                ...result,
                skipped: result.skipped + incomplete,
              },
              "*",
            );
          } catch (failure) {
            frame.current?.contentWindow?.postMessage(
              {
                type: "gpop:orders-completed",
                id: message.id,
                error:
                  failure instanceof Error
                    ? failure.message
                    : "Could not complete GPOP orders.",
              },
              "*",
            );
          } finally {
            completing.current.delete(message.id);
          }
        })();
      }
      if(message?.type === "gpop:merge-items" && typeof message.id === "string") {
        void (async()=>{try {
          if(seller || !Array.isArray(message.codes) || message.codes.length<2 || message.codes.length>50 || message.codes.some((c:unknown)=>typeof c!=="string" || !Object.hasOwn(namesRef.current,c as string))) throw Error("Choose valid items to merge.");
          await mergeRef.current(message.codes);
          frame.current?.contentWindow?.postMessage({type:"gpop:merge-result",id:message.id},"*");
        } catch(e){frame.current?.contentWindow?.postMessage({type:"gpop:merge-result",id:message.id,error:(e as Error).message},"*");}})();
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
        setHeight((previous) => {
          const next = Math.max(
            300,
            Math.min(1000000, Math.ceil(message.height) + 8),
          );
          return Math.abs(previous - next) > 2 ? next : previous;
        });
      if (
        message?.type === "gpop:tools-modal" &&
        typeof message.open === "boolean"
      )
        setToolsModalOpen(message.open);
      if (message?.type === "gpop:get-viewport")
        frame.current?.contentWindow?.postMessage(
          {
            type: "gpop:viewport",
            height: Math.round(
              window.visualViewport?.height || window.innerHeight,
            ),
          },
          "*",
        );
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
  useEffect(sendTheme, [theme,skin,comfort.simpleVisuals,comfort.highContrast]);
  useEffect(sendCatalog, [names, seller]);
  return (
    <section className="depop-tools">
      <p className="info">
        Import your Depop sales CSV and shipping PDFs, review the matches, then
        {seller
          ? " send confirmed labels into fulfillment or download them."
          : " download or print your labels."}{" "}
        {!seller &&
          "Downloading GPOP labels completes an order once all its label pages are included. "}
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
        items={items}
        products={products}
        variants={variants}
        catalogCodes={catalogCodes}
        ready={ready}
        importedIds={importedIds}
        onImport={importSubmitted}
      />
      {!ready && <div className="tools-loading" role="status"><span className="spinner" aria-hidden="true"/><span>Opening Depop Tools…</span></div>}
      <div className="depop-frame-host" style={{ height }}>
        <iframe
          ref={frame}
          title="Depop shipping matcher and box label printer"
          src={`/depop-tools/index.html?fulfillment=${seller ? "1" : "0"}&theme=${initialTheme.current}`}
          onLoad={() => {
            setToolsModalOpen(false);
            sendTheme();
            frame.current?.contentWindow?.postMessage(
              {
                type: "gpop:viewport",
                height: Math.round(
                  window.visualViewport?.height || window.innerHeight,
                ),
              },
              "*",
            );
            frame.current?.contentWindow?.postMessage(
              { type: "gpop:get-import-state" },
              "*",
            );
          }}
          sandbox="allow-scripts allow-downloads allow-popups allow-popups-to-escape-sandbox allow-modals"
          className={active && toolsModalOpen ? "tools-modal-open" : undefined}
          style={{
            height: active && toolsModalOpen ? viewport.height : height,
            top: active && toolsModalOpen ? viewport.top : undefined,
          }}
        />
      </div>
    </section>
  );
}
