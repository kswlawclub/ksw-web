export const maxLogoSize = 2 * 1024 * 1024;
export const allowedLogoTypes = ["image/png", "image/jpeg", "image/jpg", "image/webp", "image/svg+xml"];
const rasterLogoTypes = ["image/png", "image/jpeg", "image/jpg", "image/webp"];

function loadImageFromFile(file: File) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    const objectUrl = URL.createObjectURL(file);

    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Logo image could not be loaded."));
    };
    image.src = objectUrl;
  });
}

async function compressRasterLogo(file: File) {
  const image = await loadImageFromFile(file);
  const scale = Math.min(800 / image.naturalWidth, 800 / image.naturalHeight, 1);
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("Logo image could not be processed.");
  }

  canvas.width = width;
  canvas.height = height;
  context.drawImage(image, 0, 0, width, height);

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, "image/webp", 0.85);
  });

  if (!blob) {
    throw new Error("Logo image could not be compressed.");
  }

  const outputName = file.name.replace(/\.[^.]+$/, "") || "team-logo";

  return new File([blob], `${outputName}.webp`, { type: "image/webp" });
}

export function logoError(file:File) {
  return !allowedLogoTypes.includes(file.type)?"Logo must be a png, jpg, jpeg, webp, or svg image.":
    file.type==="image/svg+xml" && file.size>maxLogoSize?"Logo file must be 2MB or smaller.":"";
}

export async function prepareLogo(file:File){
  const error=logoError(file);if(error)throw Error(error);
  if(!rasterLogoTypes.includes(file.type))return file;
  let compressed: File;
  try { compressed=await compressRasterLogo(file); }
  catch { throw Error("Logo could not be compressed. Please choose another image."); }
  if(compressed.size>maxLogoSize)throw Error("Logo is still larger than 2MB after compression. Please choose a smaller image.");
  return compressed;
}
