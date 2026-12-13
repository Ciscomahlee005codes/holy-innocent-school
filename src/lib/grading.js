// The school's scoring rules in ONE place (same limits as the database).
// Change them here if the school uses a different split or grading scale.

export const ATTENDANCE_MAX = 10;
export const NOTE_MAX = 10;
export const TEST_MAX = 20;
export const CA_MAX = ATTENDANCE_MAX + NOTE_MAX + TEST_MAX;
export const EXAM_MAX = 60;

export function calculateWeightedTotal({ attendance, note, test, exam }) {
  const values = [attendance, note, test, exam];
  if (values.some((value) => value == null)) return null;
  return Math.round((attendance + note + test + exam) * 100) / 100;
}

export function gradeFor(total) {
  if (total == null) return "—";
  if (total >= 70) return "A";
  if (total >= 60) return "B";
  if (total >= 50) return "C";
  if (total >= 45) return "D";
  if (total >= 40) return "E";
  return "F";
}

// Printed on report cards; keep in step with gradeFor above
export const GRADE_KEY = "A 70–100 · B 60–69 · C 50–59 · D 45–49 · E 40–44 · F below 40";