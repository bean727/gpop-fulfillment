import { useEffect, useRef, useState } from "react";
import { matchedLabelFiles } from "./labelBridge";
import { useTheme } from "./Theme";

export default function DepopTools({
  seller,
  onLabels,
}: {
  seller: boolean;
  onLabels: (files: File[]) => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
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
      if (message?.type === "gpop:theme-ready") sendTheme();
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
