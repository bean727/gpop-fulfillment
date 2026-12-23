export function fittedPhotoSize(width: number, height: number, maximum = 2048) {
  const scale = Math.min(1, maximum / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
/** A coarse sharpness hint, never a reason to prevent saving. */
export function photoSharpness(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
) {
  let sum = 0,
    squared = 0,
    count = 0;
  const gray = (x: number, y: number) => {
    const p = (y * width + x) * 4;
    return pixels[p] * 0.299 + pixels[p + 1] * 0.587 + pixels[p + 2] * 0.114;
  };
  for (let y = 1; y < height - 1; y++)
    for (let x = 1; x < width - 1; x++) {
      const value =
        4 * gray(x, y) -
        gray(x - 1, y) -
        gray(x + 1, y) -
        gray(x, y - 1) -
        gray(x, y + 1);
      sum += value;
      squared += value * value;
      count++;
    }
  return count ? Math.max(0, squared / count - (sum / count) ** 2) : 0;
}
export async function prepareProductPhoto(file: File): Promise<File> {
  if (file.size > 40 * 1024 * 1024)
    throw new Error("Choose a photo smaller than 40 MB.");
  const url = URL.createObjectURL(file),
    image = new Image();
  try {
    image.src = url;
    await image.decode();
    const size = fittedPhotoSize(image.naturalWidth, image.naturalHeight);
    // Keep small transparent images intact. Large photos are resized on-device.
    if (
      file.size < 350000 &&
      size.width === image.naturalWidth &&
      size.height === image.naturalHeight &&
      ["image/jpeg", "image/png", "image/webp"].includes(file.type)
    )
      return file;
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext("2d");
    if (!context)
      throw new Error("Photo processing is unavailable on this device.");
    const type = file.type === "image/png" ? "image/png" : "image/jpeg";
    if (type === "image/jpeg") {
      context.fillStyle = "#fff";
      context.fillRect(0, 0, size.width, size.height);
    }
    context.drawImage(image, 0, 0, size.width, size.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, type, 0.88),
    );
    if (!blob) throw new Error("Could not prepare this photo.");
    if (
      blob.size >= file.size &&
      size.width === image.naturalWidth &&
      size.height === image.naturalHeight &&
      ["image/jpeg", "image/png", "image/webp"].includes(file.type)
    )
      return file;
    return new File(
      [blob],
      file.name.replace(/\.[^.]+$/, "") +
        (type === "image/png" ? ".png" : ".jpg"),
      { type },
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
