import { photos } from "../scan/photo";
import { quietButton } from "../ui/buttons";

/** The picture they picked, kept only in this tab. */
export function SeePhoto({ id }: { id: string }) {
  const photo = photos.get(id);
  if (!photo) return null;
  return (
    <a href={photo.url} target="_blank" rel="noreferrer" className={quietButton}>
      {photo.isPdf ? "See the PDF" : "See the photo"}
    </a>
  );
}
