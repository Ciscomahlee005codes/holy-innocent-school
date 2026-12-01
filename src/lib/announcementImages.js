import { supabase } from "./supabase.js";

// Used by the admin Announcements page (upload) and the landing page (show).

export const IMAGE_BUCKET = "announcement-images";

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_INPUT_BYTES = 15 * 1024 * 1024; // phone photos can be big; we shrink them below
const MAX_SIDE = 1600; // pixels, sharp on a big screen but still light

// Returns a message if the file can't be used, or "" if it's fine
export function checkImage(file) {
  if (!ALLOWED_TYPES.includes(file.type)) return "Use a JPG, PNG or WebP image.";
  if (file.size > MAX_INPUT_BYTES) return "That image is too large. Choose one under 15 MB.";
  return "";
}

// Shrinks the image and converts it to JPEG (usually 200 to 500 KB)
async function compressImage(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);

  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff"; // PNGs with transparency get a white background
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
  if (!blob) throw new Error("Could not process the image.");
  return blob;
}

// Uploads the image and returns its path (save it in announcements.image_path)
export async function uploadAnnouncementImage(file) {
  const blob = await compressImage(file);
  const path = `${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage
    .from(IMAGE_BUCKET)
    .upload(path, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
  if (error) throw error;
  return path;
}

// Best effort: a leftover file is harmless, so errors are ignored
export async function removeAnnouncementImage(path) {
  if (!path) return;
  await supabase.storage.from(IMAGE_BUCKET).remove([path]);
}

// The permanent public link for an image path (or null if there is no image)
export function getAnnouncementImageUrl(path) {
  if (!path) return null;
  return supabase.storage.from(IMAGE_BUCKET).getPublicUrl(path).data.publicUrl;
}