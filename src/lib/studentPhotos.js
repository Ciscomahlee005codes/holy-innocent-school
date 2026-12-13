import { supabase } from "./supabase.js";

// Shared by every part of the app that shows a student's photo
// (Students page, dashboard, result sheets, report cards...).

export const PHOTO_BUCKET = "student-photos";

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const HEIC_TYPES = ["image/heic", "image/heif"];
const MAX_INPUT_BYTES = 10 * 1024 * 1024; // phone photos can be big; we shrink them below
const MAX_SIDE = 600; // pixels, plenty for a result sheet or ID card

function isHeicPhoto(file) {
  return HEIC_TYPES.includes(file.type.toLowerCase()) || /\.(heic|heif)$/i.test(file.name);
}

async function convertHeicPhoto(file) {
  const { convertHeic } = await import("@keeratita/heic-converter");
  return convertHeic(file, { to: "jpeg", quality: 0.9 });
}

// Returns a message if the file can't be used, or "" if it's fine
export function checkPhoto(file) {
  if (!ALLOWED_TYPES.includes(file.type) && !isHeicPhoto(file)) {
    return "Use a JPG, PNG, WebP or HEIC photo.";
  }
  if (file.size > MAX_INPUT_BYTES) return "That photo is too large. Choose one under 10 MB.";
  return "";
}

export function getPhotoPreview(file) {
  return isHeicPhoto(file) ? convertHeicPhoto(file) : Promise.resolve(file);
}

// Shrinks the photo and converts it to JPEG (usually 50 to 150 KB)
export async function compressPhoto(file) {
  const source = isHeicPhoto(file) ? await convertHeicPhoto(file) : file;
  const bitmap = await createImageBitmap(source);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);

  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff"; // PNGs with transparency get a white background
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  if (!blob) throw new Error("Could not process the photo.");
  return blob;
}

// Uploads a new photo and returns its path (save it in students.photo_path).
// Every upload gets a fresh path, so a replaced photo never shows stale from a cache.
export async function uploadStudentPhoto(studentId, file) {
  const blob = await compressPhoto(file);
  const path = `${studentId}/${Date.now()}.jpg`;
  const { error } = await supabase.storage
    .from(PHOTO_BUCKET)
    .upload(path, blob, { contentType: "image/jpeg", cacheControl: "3600" });
  if (error) throw error;
  return path;
}

// Best effort: a leftover file is harmless, so errors are ignored
export async function removeStudentPhotos(paths) {
  const list = paths.filter(Boolean);
  if (list.length === 0) return;
  await supabase.storage.from(PHOTO_BUCKET).remove(list);
}

// Turns stored paths into temporary links: { "<path>": "<https link>" }
// The links stop working after `expiresIn` seconds (default 1 hour).
export async function getStudentPhotoUrls(paths, expiresIn = 3600) {
  const unique = [...new Set(paths.filter(Boolean))];
  if (unique.length === 0) return {};

  const { data, error } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls(unique, expiresIn);
  if (error || !data) return {};

  return Object.fromEntries(
    data.filter((item) => item.signedUrl).map((item) => [item.path, item.signedUrl])
  );
}