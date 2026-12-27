import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { Directory, File, Paths } from "expo-file-system";

import { Problem } from "../server";

const SHORT_SIDE = 1800;
const LONG_SIDE = 5000;
const MOST_BYTES = 10_000_000;

/** Photos of bills, for looking at while checking them. They're gone when the app closes. */
export const photos = new Map<string, string>();

/** Makes a phone photo small enough to send quickly and still sharp enough to read. */
export async function prepare(uri: string, isPdf: boolean): Promise<File> {
  if (isPdf) return checked(new File(uri));
  try {
    const picture = await ImageManipulator.manipulate(uri).renderAsync();
    const { width, height } = picture;
    // By both sides, because a long receipt has to keep its width to stay readable
    const scale = Math.min(1, SHORT_SIDE / Math.min(width, height), LONG_SIDE / Math.max(width, height));
    const small = scale < 1 ? await ImageManipulator.manipulate(picture).resize({ width: Math.round(width * scale) }).renderAsync() : picture;
    const saved = await small.saveAsync({ compress: 0.88, format: SaveFormat.JPEG });
    return checked(new File(saved.uri));
  } catch (error) {
    if (error instanceof Problem) throw error;
    throw new Problem("That file can’t be opened. Use a photo or a PDF of the bill.");
  }
}

function checked(file: File): File {
  if (file.size > MOST_BYTES) throw new Problem("That file is over 10 MB. Use a smaller one.");
  return file;
}

/** Bills from the last time the app was open don't stay on the phone. */
export function forgetPhotos() {
  photos.clear();
  for (const name of ["Camera", "ImageManipulator", "DocumentPicker"]) {
    try {
      const folder = new Directory(Paths.cache, name);
      if (folder.exists) folder.delete();
    } catch {
      // Android clears it by itself when it needs the room
    }
  }
}
