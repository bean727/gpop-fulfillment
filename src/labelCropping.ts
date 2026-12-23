import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
type CropTools = {
  edit: (options: {
    file: File;
    pdfjs: unknown;
    PDFLib: unknown;
  }) => Promise<File | null>;
  inspect: (file: File, pdfjs: unknown) => Promise<string>;
};
declare global {
  var GPOPLabelCrop: CropTools;
}
let loading:
  | Promise<{
      crop: CropTools;
      pdfjs: typeof import("pdfjs-dist");
      PDFLib: typeof import("pdf-lib");
    }>
  | undefined;
export function labelCropTools() {
  return (loading ||= (async () => {
    if (!document.querySelector("link[data-label-crop]")) {
      const css = document.createElement("link");
      css.rel = "stylesheet";
      css.href = "/label-crop.css";
      css.dataset.labelCrop = "true";
      document.head.append(css);
    }
    if (!globalThis.GPOPLabelCrop) {
      await new Promise<void>((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "/label-crop.js";
        script.onload = () =>
          globalThis.GPOPLabelCrop
            ? resolve()
            : reject(
                new Error(
                  "The crop editor did not initialize. Refresh and try again.",
                ),
              );
        script.onerror = () => {
          script.remove();
          reject(
            new Error(
              "The crop editor could not load. Check your connection and try again.",
            ),
          );
        };
        document.head.append(script);
      });
    }
    const [pdfjs, PDFLib] = await Promise.all([
      import("pdfjs-dist"),
      import("pdf-lib"),
    ]);
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
    return { crop: globalThis.GPOPLabelCrop, pdfjs, PDFLib };
  })().catch((error) => {
    loading = undefined;
    throw error;
  }));
}
export async function cropShippingLabel(file: File) {
  const { crop, pdfjs, PDFLib } = await labelCropTools();
  return crop.edit({ file, pdfjs, PDFLib });
}
export async function labelCropWarning(file: File) {
  const { crop, pdfjs } = await labelCropTools();
  return crop.inspect(file, pdfjs);
}
