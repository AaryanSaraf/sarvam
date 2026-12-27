import { Problem } from "@shared/server";

const SHORT_SIDE = 1800;
const LONG_SIDE = 5000;
const MOST_BYTES = 10_000_000;

/** Photos of bills, for looking at while checking them. They're gone when the page closes. */
export const photos = new Map<string, { url: string; isPdf: boolean }>();

/** Makes a phone photo small enough to send quickly and still sharp enough to read. */
export async function prepare(file: File): Promise<Blob> {
  if (file.type === "application/pdf") return checked(file);
  let picture: ImageBitmap;
  try {
    picture = await createImageBitmap(file);
  } catch {
    if (/^image\/(jpeg|png)$/.test(file.type)) return checked(file);
    throw new Problem("That file can’t be opened here. Use a JPG, PNG or PDF of the bill.");
  }
  const { width, height } = picture;
  // By both sides, because a long receipt has to keep its width to stay readable
  const scale = Math.min(1, SHORT_SIDE / Math.min(width, height), LONG_SIDE / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const pen = canvas.getContext("2d");
  if (!pen) return checked(file);
  // JPEG has no see-through, and without paper behind it dark text would end up on black
  pen.fillStyle = "white";
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  const small = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.88));
  return checked(small ?? file);
}

function checked(file: Blob): Blob {
  if (file.size > MOST_BYTES) throw new Problem("That file is over 10 MB. Use a smaller one.");
  return file;
}

export function forgetPhotos() {
  for (const { url } of photos.values()) URL.revokeObjectURL(url);
  photos.clear();
}
