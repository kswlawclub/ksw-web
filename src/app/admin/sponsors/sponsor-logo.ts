const MiB = 1024 * 1024;
const uploadLimit = 2 * MiB;
const inputLimit = 16 * MiB;
const extensions = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const logoTypes = [...Object.keys(extensions), "image/jpg", "image/svg+xml"];

export class LogoError extends Error {}
const unreadable = "Cannot read this logo. Choose a valid image.";
const tooLarge = "Choose a logo up to 16 MiB, 16 MP and 8192 pixels per side.";

export function fileLabel(file: File) {
  const format = file.type === "image/svg+xml" ? "SVG" : file.type.slice(6).toUpperCase();
  const size = file.size >= MiB ? (file.size / MiB).toFixed(2) + " MiB" : Math.ceil(file.size / 1024) + " KiB";
  return format + " · " + size;
}

function checkDimensions(width: number, height: number) {
  if (!width || !height) throw new LogoError(unreadable);
  if (Math.max(width, height) > 8192 || width * height > 16_777_216) throw new LogoError(tooLarge);
}

// Bound the pixel budget before the browser allocates the decoded raster.
// JPEG frame markers can follow EXIF / ICC segments, unlike PNG and WebP.
async function checkHeader(file: File) {
  const jpeg = file.type === "image/jpeg" || file.type === "image/jpg";
  const data = new DataView(await file.slice(0, jpeg ? 2 * MiB : 32).arrayBuffer());
  if (data.byteLength < 24) throw new LogoError(unreadable);
  if (file.type === "image/png" && data.getUint32(0) === 0x89504e47 && data.getUint32(12) === 0x49484452) {
    return checkDimensions(data.getUint32(16), data.getUint32(20));
  }
  if (file.type === "image/webp" && data.byteLength >= 25 &&
      data.getUint32(0) === 0x52494646 && data.getUint32(8) === 0x57454250) {
    const chunk = String.fromCharCode(...new Uint8Array(data.buffer, 12, 4));
    if (chunk === "VP8X" && data.byteLength >= 30) {
      const size = (at: number) => 1 + data.getUint16(at, true) + data.getUint8(at + 2) * 65536;
      return checkDimensions(size(24), size(27));
    }
    if (chunk === "VP8L") {
      const bits = data.getUint32(21, true);
      return checkDimensions(1 + (bits & 0x3fff), 1 + ((bits >>> 14) & 0x3fff));
    }
    if (chunk === "VP8 " && data.byteLength >= 30) return checkDimensions(data.getUint16(26, true) & 0x3fff, data.getUint16(28, true) & 0x3fff);
  }
  if (jpeg && data.getUint16(0) === 0xffd8) {
    let offset = 2;
    while (offset + 9 <= data.byteLength && data.getUint8(offset) === 0xff) {
      const marker = data.getUint8(offset + 1);
      if (marker === 0xff) { offset++; continue; }
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return checkDimensions(data.getUint16(offset + 7), data.getUint16(offset + 5));
      }
      const length = data.getUint16(offset + 2);
      if (marker === 0xda || length < 2) break;
      offset += length + 2;
    }
  }
  throw new LogoError(unreadable);
}

async function encode(image: HTMLImageElement, file: File, signal: AbortSignal) {
  const canvas = document.createElement("canvas");
  const width = image.naturalWidth, height = image.naturalHeight;
  const jpeg = file.type === "image/jpeg" || file.type === "image/jpg";
  try {
    for (const edge of [1600, 1280, 960, 640]) {
      signal.throwIfAborted();
      const scale = Math.min(1, edge / Math.max(width, height));
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new LogoError("Logo image could not be processed.");
      context.imageSmoothingQuality = "high";
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      // Prefer lossless edges on PNG. Some browsers return PNG for a WebP request.
      const formats = jpeg ? ["image/jpeg"] : file.type === "image/png" && edge === 1600
        ? ["image/png", "image/webp"] : ["image/webp"];
      for (const type of formats) {
        const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, 0.94));
        signal.throwIfAborted();
        if (!blob?.size || (blob.type !== type && blob.type !== "image/png")) {
          throw new LogoError("Logo could not be compressed. Please choose another image.");
        }
        if (blob.size <= uploadLimit) {
          const ext = extensions[blob.type as keyof typeof extensions];
          return new File([blob], (file.name.replace(/\.[^.]+$/, "") || "logo") + "." + ext, { type: blob.type });
        }
      }
    }
    throw new LogoError("Logo is still larger than 2MB after compression. Please choose a smaller image.");
  } finally {
    canvas.width = canvas.height = 0;
  }
}

export async function prepareSponsorLogo(file: File, signal: AbortSignal) {
  if (!logoTypes.includes(file.type)) throw new LogoError("Logo must be a png, jpg, jpeg, webp, or svg image.");
  const svg = file.type === "image/svg+xml";
  if (svg && file.size > uploadLimit) throw new LogoError("SVG must be 2 MiB or smaller. Choose a smaller SVG or a raster logo.");
  if (file.size > inputLimit) throw new LogoError(tooLarge);
  if (!svg) await checkHeader(file);
  signal.throwIfAborted();

  const image = new Image();
  const url = URL.createObjectURL(file);
  const release = () => { image.removeAttribute("src"); URL.revokeObjectURL(url); };
  signal.addEventListener("abort", release, { once: true });
  try {
    image.src = url;
    // Native decoding applies EXIF orientation. Validate even files we pass through.
    await image.decode().catch(() => { throw new LogoError(unreadable); });
    signal.throwIfAborted();
    if (!svg) checkDimensions(image.naturalWidth, image.naturalHeight);
    if (file.size <= uploadLimit) return file;
    return await encode(image, file, signal);
  } finally {
    signal.removeEventListener("abort", release);
    if (!signal.aborted) release();
  }
}
