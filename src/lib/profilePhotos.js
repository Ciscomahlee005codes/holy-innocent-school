import { supabase } from "./supabase.js";
import { compressPhoto } from "./studentPhotos.js";

// Staff profile photos. Same idea as student photos, in their own private bucket.
// Each person's files live in a folder named after their user id.

export const STAFF_PHOTO_BUCKET = "staff-photos";

// Uploads a new photo and returns its path (save it in profiles.photo_path).
// Every upload gets a fresh path, so a replaced photo never shows stale from a cache.
export async function uploadStaffPhoto(userId, file) {
  const blob = await compressPhoto(file);
  const path = `${userId}/${Date.now()}.jpg`;
  const { error } = await supabase.storage
    .from(STAFF_PHOTO_BUCKET)
    .upload(path, blob, { contentType: "image/jpeg", cacheControl: "3600" });
  if (error) throw error;
  return path;
}

// Best effort: a leftover file is harmless, so errors are ignored
export async function removeStaffPhoto(path) {
  if (!path) return;
  await supabase.storage.from(STAFF_PHOTO_BUCKET).remove([path]);
}

// Temporary links for stored paths: { "<path>": "<https link>" }
// (Admins can use this for the whole staff list too.)
export async function getStaffPhotoUrls(paths, expiresIn = 3600) {
  const unique = [...new Set(paths.filter(Boolean))];
  if (unique.length === 0) return {};

  const { data, error } = await supabase.storage.from(STAFF_PHOTO_BUCKET).createSignedUrls(unique, expiresIn);
  if (error || !data) return {};

  return Object.fromEntries(
    data.filter((item) => item.signedUrl).map((item) => [item.path, item.signedUrl])
  );
}