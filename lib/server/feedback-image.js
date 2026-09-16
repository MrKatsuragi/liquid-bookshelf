import sharp from "sharp";
import { FeedbackError, MAX_SCREENSHOT_BYTES } from "../feedback/model.js";
export async function normalizeScreenshot(bytes, extension) {
  try {
    // Decoding rejects spoofed files; re-encoding strips EXIF/location metadata.
    const image = await sharp(Buffer.from(bytes), {
      limitInputPixels: 40000000,
      animated: false,
    })
      .rotate()
      .resize({
        width: 2400,
        height: 2400,
        fit: "inside",
        withoutEnlargement: true,
      })
      .toFormat(extension === "jpg" ? "jpeg" : extension)
      .toBuffer();
    if (image.length > MAX_SCREENSHOT_BYTES) throw new Error("Image too large");
    return image;
  } catch {
    throw new FeedbackError(
      "This screenshot could not be read. Choose another image.",
    );
  }
}
