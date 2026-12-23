import { Platform } from "react-native";

// Photos stay sharp enough to read a receipt or a delivery note at this size.
const LONGEST_SIDE = 2000;
const QUALITY = 0.8;
const SMALL_ENOUGH = 500_000;

/**
 * A smaller JPEG copy of a photo chosen in the browser, or null to send the original.
 * The browser hands over photos exactly as the phone took them, 3 to 5 MB each, which is
 * slow on a weak signal and fills the storage. The phone app compresses them itself.
 */
export async function smallerPhoto(uri: string, size: number): Promise<Blob | null> {
  if (Platform.OS !== "web" || size <= SMALL_ENOUGH) return null;
  try {
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = reject;
      image.src = uri;
    });
    const scale = Math.min(1, LONGEST_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    const context = canvas.getContext("2d");
    if (!context) return null;
    // JPEG has no transparency: without this, see-through parts turn black.
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const copy = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", QUALITY));
    // iPhones keep a canvas in memory until it is emptied, and ten photos add up.
    canvas.width = canvas.height = 0;
    return copy && copy.size < size ? copy : null;
  } catch {
    // The browser can't open this file: let the upload explain what is wrong with it.
    return null;
  }
}
