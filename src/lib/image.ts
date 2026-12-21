import type { MealImage } from "./meals";

/** Longest side of the photo sent to Gemini. Plenty to recognise food; keeps uploads around 100–300 KB. */
const MAX_SIDE = 1280;

async function decode(file: File): Promise<CanvasImageSource & { width: number; height: number }> {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    // Some browsers can't decode every format with createImageBitmap; an <img> element often can.
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

/** Shrinks a photo in the browser and returns it as base64 JPEG. Throws a readable Error if it can't be read. */
export async function prepareMealPhoto(file: File): Promise<MealImage> {
  if (!file.type.startsWith("image/")) throw new Error("That file isn't a photo.");

  let source;
  try {
    source = await decode(file);
  } catch {
    throw new Error("This photo format couldn't be opened. Try a JPEG or PNG, or take the photo again.");
  }

  const scale = Math.min(1, MAX_SIDE / Math.max(source.width, source.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(source.width * scale);
  canvas.height = Math.round(source.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Couldn't process the photo.");
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  if ("close" in source && typeof source.close === "function") source.close();

  const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
  return { mimeType: "image/jpeg", data: dataUrl.slice(dataUrl.indexOf(",") + 1) };
}

export const imageSrc = (img: MealImage) => `data:${img.mimeType};base64,${img.data}`;
