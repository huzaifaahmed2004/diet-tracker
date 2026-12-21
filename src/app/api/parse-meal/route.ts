import { HttpError, errorResponse, requireUser } from "@/lib/auth-server";
import { parseMeal, type MealImage } from "@/lib/gemini";
import { loadSavedFoods } from "@/lib/server-data";

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
/** ~3 MB of image after base64. The browser resizes photos to well under this. */
const MAX_IMAGE_CHARS = 4_000_000;

function readImage(raw: unknown): MealImage | undefined {
  if (raw == null) return undefined;
  const img = raw as { mimeType?: unknown; data?: unknown };
  if (typeof img.mimeType !== "string" || !IMAGE_TYPES.has(img.mimeType)) throw new HttpError(400, "Use a JPEG, PNG or WebP photo.");
  if (typeof img.data !== "string" || !/^[A-Za-z0-9+/=]+$/.test(img.data)) throw new HttpError(400, "The photo couldn't be read.");
  if (img.data.length > MAX_IMAGE_CHARS) throw new HttpError(413, "That photo is too large. Try another one.");
  return { mimeType: img.mimeType as MealImage["mimeType"], data: img.data };
}

/**
 * POST /api/parse-meal  { text?: "2 anday aur 1 paratha", image?: { mimeType, data } }
 * → { items: [...], question: "" }
 * Nothing is saved here (the photo included): the browser shows the result for review and saves it after you confirm.
 */
export async function POST(request: Request) {
  try {
    const { uid } = await requireUser(request);

    const body = (await request.json().catch(() => null)) as { text?: unknown; image?: unknown } | null;
    const text = typeof body?.text === "string" ? body.text.trim() : "";
    const image = readImage(body?.image);
    if (!text && !image) throw new HttpError(400, "Describe what you ate, or add a photo.");
    if (text.length > 1000) throw new HttpError(400, "That's too long. Keep it under 1,000 characters.");

    const savedFoods = await loadSavedFoods(uid);
    return Response.json(await parseMeal(text, savedFoods, image));
  } catch (err) {
    return errorResponse(err);
  }
}
