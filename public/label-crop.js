/* Shared, local-only label cropping for uploads and the isolated Depop tool. */
(function (root) {
  "use strict";
  const full = () => ({ left: 0, top: 0, right: 1, bottom: 1 });
  function warning(width, height, bounds) {
    const ratio = Math.min(width, height) / Math.max(width, height);
    if (!Number.isFinite(ratio) || ratio <= 0) return "";
    if (ratio < 0.6 || ratio > 0.74)
      return "This page may include extra content or a full-page layout. Review the crop and keep the entire label and all barcodes.";
    if (
      bounds &&
      (bounds.left + 1 - bounds.right > 0.24 ||
        bounds.top + 1 - bounds.bottom > 0.24)
    )
      return "This label appears to have large margins. Review the crop before printing.";
    return "";
  }
  function contentBounds(canvas) {
    const { width: w, height: h } = canvas;
    if (!w || !h) return null;
    const pixels = canvas
      .getContext("2d", { willReadFrequently: true })
      .getImageData(0, 0, w, h).data;
    let left = w,
      right = 0,
      top = h,
      bottom = 0,
      count = 0;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (pixels[i] < 215 || pixels[i + 1] < 215 || pixels[i + 2] < 215) {
          left = Math.min(left, x);
          right = Math.max(right, x + 1);
          top = Math.min(top, y);
          bottom = Math.max(bottom, y + 1);
          count++;
        }
      }
    return count > w * h * 0.002
      ? { left: left / w, right: right / w, top: top / h, bottom: bottom / h }
      : null;
  }
  function pdfBounds(viewport, rect) {
    const corners = [
      [rect.left, rect.top],
      [rect.right, rect.top],
      [rect.left, rect.bottom],
      [rect.right, rect.bottom],
    ].map(([x, y]) =>
      viewport.convertToPdfPoint(x * viewport.width, y * viewport.height),
    );
    const xs = corners.map((p) => p[0]),
      ys = corners.map((p) => p[1]);
    const x = Math.min(...xs),
      y = Math.min(...ys),
      width = Math.max(...xs) - x,
      height = Math.max(...ys) - y;
    if (
      ![x, y, width, height].every(Number.isFinite) ||
      width < 1 ||
      height < 1
    )
      throw Error("Select a larger crop area.");
    return { x, y, width, height };
  }
  async function cropPdfBytes(bytes, crops, PDFLib, singlePage) {
    const source = await PDFLib.PDFDocument.load(bytes);
    const output = await PDFLib.PDFDocument.create();
    const indices =
      singlePage === undefined ? source.getPageIndices() : [singlePage];
    const pages = await output.copyPages(source, indices);
    pages.forEach((page, index) => {
      const box = crops.get(indices[index]);
      if (box) {
        page.setCropBox(box.x, box.y, box.width, box.height);
        page.setMediaBox(box.x, box.y, box.width, box.height);
        page.setTrimBox(box.x, box.y, box.width, box.height);
      }
      output.addPage(page);
    });
    return output.save();
  }
  async function renderPage(page, canvas, max = 900) {
    const original = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({
      scale: Math.min(2, max / Math.max(original.width, original.height)),
    });
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    await page.render({
      canvas,
      canvasContext: canvas.getContext("2d"),
      viewport,
      background: "#fff",
    }).promise;
    return original;
  }
  async function imageFrom(file) {
    const url = URL.createObjectURL(file),
      image = new Image();
    try {
      image.src = url;
      await image.decode();
      return image;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  async function inspectPage(page) {
    const canvas = document.createElement("canvas");
    try {
      const view = await renderPage(page, canvas, 420);
      return warning(view.width, view.height, contentBounds(canvas));
    } finally {
      canvas.width = canvas.height = 0;
    }
  }
  async function inspect(file, pdfjs) {
    if (file.type === "application/pdf") {
      const doc = await pdfjs.getDocument({
        data: new Uint8Array(await file.arrayBuffer()),
        isEvalSupported: false,
      }).promise;
      try {
        for (let n = 1; n <= doc.numPages; n++) {
          const result = await inspectPage(await doc.getPage(n));
          if (result)
            return doc.numPages > 1 ? "Page " + n + ": " + result : result;
        }
        return "";
      } finally {
        await doc.destroy();
      }
    }
    const image = await imageFrom(file),
      canvas = document.createElement("canvas");
    const scale = Math.min(
      1,
      420 / Math.max(image.naturalWidth, image.naturalHeight),
    );
    canvas.width = Math.ceil(image.naturalWidth * scale);
    canvas.height = Math.ceil(image.naturalHeight * scale);
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
    try {
      return warning(
        image.naturalWidth,
        image.naturalHeight,
        contentBounds(canvas),
      );
    } finally {
      canvas.width = canvas.height = 0;
    }
  }
  let editing = false;
  async function edit({
    file,
    pdfjs,
    PDFLib,
    pageIndex = 0,
    singlePage = false,
  }) {
    if (editing) throw Error("Finish the current crop first.");
    editing = true;
    const oldFocus = document.activeElement;
    let pdf = null,
      dialog = null;
    try {
      const pdfFile = file.type === "application/pdf",
        bytes = pdfFile ? new Uint8Array(await file.arrayBuffer()) : null;
      if (pdfFile)
        pdf = await pdfjs.getDocument({
          data: bytes.slice(),
          isEvalSupported: false,
        }).promise;
      const image = pdfFile ? null : await imageFrom(file),
        crops = new Map(),
        rects = new Map();
      let index = pageIndex,
        rect = full(),
        viewport = null,
        drag = null,
        rendering = false,
        loaded = false,
        saving = false;
      dialog = document.createElement("dialog");
      dialog.className = "gpop-label-crop";
      dialog.setAttribute("aria-label", "Crop shipping label");
      dialog.innerHTML =
        '<div class="lc-head"><h2>Crop shipping label</h2><button type="button" data-close aria-label="Close label crop">×</button></div><p>Drag a box around the label, then fine-tune its edges. Keep every barcode and the full delivery address inside the box.</p><label class="lc-page" ' +
        (!pdf || singlePage ? "hidden" : "") +
        '>Page <select data-page aria-label="Label page to crop"></select></label><div class="lc-surface"><canvas aria-label="Shipping label crop preview"></canvas><div class="lc-box" aria-hidden="true"></div></div><div class="lc-edges"></div><p class="lc-error" role="alert"></p><div class="lc-actions"><button type="button" data-reset>Reset this page</button><button type="button" data-cancel>Cancel</button><button type="button" data-save class="lc-save">Apply crop</button></div>';
      document.body.append(dialog);
      const find = (s) => dialog.querySelector(s),
        canvas = find("canvas"),
        surface = find(".lc-surface"),
        box = find(".lc-box"),
        pageSelect = find("[data-page]"),
        error = find(".lc-error"),
        save = find("[data-save]");
      const inputs = {};
      for (const edge of ["left", "top", "right", "bottom"]) {
        const label = document.createElement("label"),
          input = document.createElement("input"),
          out = document.createElement("output");
        input.type = "range";
        input.min = "0";
        input.max = "100";
        input.step = ".1";
        input.setAttribute(
          "aria-label",
          edge[0].toUpperCase() + edge.slice(1) + " crop edge",
        );
        label.append(
          document.createTextNode(edge[0].toUpperCase() + edge.slice(1) + " "),
          out,
          input,
        );
        find(".lc-edges").append(label);
        inputs[edge] = { input, out };
        input.oninput = () => {
          let value = Number(input.value) / 100;
          if (edge === "left") value = Math.min(value, rect.right - 0.02);
          if (edge === "right") value = Math.max(value, rect.left + 0.02);
          if (edge === "top") value = Math.min(value, rect.bottom - 0.02);
          if (edge === "bottom") value = Math.max(value, rect.top + 0.02);
          rect[edge] = Math.max(0, Math.min(1, value));
          update();
        };
      }
      function update() {
        box.style.left = rect.left * 100 + "%";
        box.style.top = rect.top * 100 + "%";
        box.style.width = (rect.right - rect.left) * 100 + "%";
        box.style.height = (rect.bottom - rect.top) * 100 + "%";
        for (const [edge, { input, out }] of Object.entries(inputs)) {
          input.disabled = saving || rendering || !loaded;
          input.value = String(rect[edge] * 100);
          out.textContent = Math.round(rect[edge] * 100) + "%";
        }
        rects.set(index, { ...rect });
        if (
          viewport &&
          rect.right - rect.left >= 0.02 &&
          rect.bottom - rect.top >= 0.02
        )
          crops.set(index, pdfBounds(viewport, rect));
        save.disabled =
          rendering ||
          !loaded ||
          saving ||
          rect.right - rect.left < 0.02 ||
          rect.bottom - rect.top < 0.02;
      }
      async function show() {
        rendering = true;
        loaded = false;
        viewport = null;
        pageSelect.disabled = true;
        save.disabled = true;
        error.textContent = "";
        try {
          rect = rects.get(index) || full();
          if (pdf) {
            const page = await pdf.getPage(index + 1);
            viewport = await renderPage(page, canvas);
          } else {
            const scale = Math.min(
              1,
              1000 / Math.max(image.naturalWidth, image.naturalHeight),
            );
            canvas.width = Math.ceil(image.naturalWidth * scale);
            canvas.height = Math.ceil(image.naturalHeight * scale);
            canvas
              .getContext("2d")
              .drawImage(image, 0, 0, canvas.width, canvas.height);
          }
          loaded = true;
          surface.style.aspectRatio = canvas.width + "/" + canvas.height;
          surface.style.width =
            "min(100%, " +
            Math.round((440 * canvas.width) / canvas.height) +
            "px)";
        } catch (e) {
          error.textContent = e.message;
        } finally {
          rendering = false;
          pageSelect.disabled = false;
          update();
        }
      }
      function point(e) {
        const bounds = surface.getBoundingClientRect();
        return {
          x: Math.max(0, Math.min(1, (e.clientX - bounds.left) / bounds.width)),
          y: Math.max(0, Math.min(1, (e.clientY - bounds.top) / bounds.height)),
        };
      }
      surface.onpointerdown = (e) => {
        if (rendering || saving || !loaded || e.button !== 0) return;
        drag = point(e);
        surface.setPointerCapture(e.pointerId);
      };
      surface.onpointermove = (e) => {
        if (!drag) return;
        const p = point(e);
        rect = {
          left: Math.min(drag.x, p.x),
          top: Math.min(drag.y, p.y),
          right: Math.max(drag.x, p.x),
          bottom: Math.max(drag.y, p.y),
        };
        if (rect.right - rect.left > 0.002 && rect.bottom - rect.top > 0.002)
          update();
      };
      surface.onpointerup = () => {
        drag = null;
        update();
      };
      surface.onlostpointercapture = () => {
        drag = null;
      };
      if (pdf)
        for (let n = 0; n < pdf.numPages; n++) {
          const option = document.createElement("option");
          option.value = String(n);
          option.textContent = n + 1 + " of " + pdf.numPages;
          pageSelect.append(option);
        }
      pageSelect.value = String(index);
      pageSelect.onchange = () => {
        if (rendering) return;
        index = Number(pageSelect.value);
        void show();
      };
      find("[data-reset]").onclick = () => {
        if (saving || rendering) return;
        rect = full();
        update();
      };
      await show();
      dialog.showModal();
      return await new Promise((resolve) => {
        const cancel = () => {
          if (!saving) resolve(null);
        };
        find("[data-close]").onclick = cancel;
        find("[data-cancel]").onclick = cancel;
        dialog.oncancel = (e) => {
          e.preventDefault();
          cancel();
        };
        save.onclick = async () => {
          if (saving || rendering || !loaded) return;
          saving = true;
          update();
          pageSelect.disabled = true;
          error.textContent = "";
          try {
            let blob;
            if (pdf) {
              const result = await cropPdfBytes(
                bytes,
                crops,
                PDFLib,
                singlePage ? index : undefined,
              );
              blob = new Blob([result], { type: "application/pdf" });
            } else {
              const sw = (rect.right - rect.left) * image.naturalWidth,
                sh = (rect.bottom - rect.top) * image.naturalHeight,
                scale = Math.min(
                  1,
                  6000 / Math.max(sw, sh),
                  Math.sqrt(16000000 / (sw * sh)),
                );
              const out = document.createElement("canvas");
              out.width = Math.max(1, Math.round(sw * scale));
              out.height = Math.max(1, Math.round(sh * scale));
              out
                .getContext("2d")
                .drawImage(
                  image,
                  rect.left * image.naturalWidth,
                  rect.top * image.naturalHeight,
                  sw,
                  sh,
                  0,
                  0,
                  out.width,
                  out.height,
                );
              blob = await new Promise((r) => out.toBlob(r, "image/png"));
            }
            if (!blob) throw Error("Could not crop this label.");
            if (blob.size > 10 * 1024 * 1024)
              throw Error(
                "This crop exceeds 10 MB. Select a smaller label area.",
              );
            resolve(
              new File(
                [blob],
                file.name.replace(/\.[^.]+$/, "").replace(/-cropped$/, "") +
                  "-cropped." +
                  (pdf ? "pdf" : "png"),
                { type: blob.type },
              ),
            );
          } catch (e) {
            error.textContent = e.message;
          } finally {
            saving = false;
            pageSelect.disabled = false;
            update();
          }
        };
      });
    } finally {
      dialog?.remove();
      if (pdf) await pdf.destroy();
      editing = false;
      oldFocus?.focus();
    }
  }
  root.GPOPLabelCrop = {
    edit,
    inspect,
    inspectPage,
    warning,
    contentBounds,
    pdfBounds,
    cropPdfBytes,
  };
})(globalThis);
