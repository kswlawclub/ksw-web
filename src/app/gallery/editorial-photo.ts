import type { GalleryImage } from "@/components/gallery-grid";

export function selectEditorialPhoto(images: readonly GalleryImage[]) {
  const isTeamTalk = (photo: GalleryImage) => photo.title.trim().toLowerCase() === "team talk";
  const homeCover = images.find(isTeamTalk);
  const isAlternative = (photo: GalleryImage) => !homeCover || (
    !isTeamTalk(photo) && (photo.fullSrc || photo.src) !== (homeCover.fullSrc || homeCover.src)
  );
  return images.find(photo => photo.category === "Matchday" && isAlternative(photo))
    ?? images.find(isAlternative) ?? images[0] ?? null;
}
