const STORAGE_KEY = "holy-innocent-school:announcements";
export const ANNOUNCEMENTS_UPDATED_EVENT = "holy-innocent-school:announcements-updated";

export function getAnnouncements() {
  const saved = window.localStorage.getItem(STORAGE_KEY);
  if (saved === null) return [];

  const announcements = JSON.parse(saved);
  if (!Array.isArray(announcements) || announcements.some((item) => (
    !item
    || typeof item.id !== "string"
    || typeof item.title !== "string"
    || !["event", "announcement"].includes(item.type)
    || typeof item.date !== "string"
    || typeof item.body !== "string"
    || typeof item.createdAt !== "string"
  ))) {
    throw new Error("Saved announcements are not in the expected format.");
  }
  return announcements;
}

export function saveAnnouncements(announcements) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(announcements));
  window.dispatchEvent(new Event(ANNOUNCEMENTS_UPDATED_EVENT));
}
