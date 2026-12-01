export function getGrade(score) {
  if (score >= 80) return "A";
  if (score >= 70) return "B";
  if (score >= 60) return "C";
  if (score >= 50) return "D";
  if (score >= 40) return "E";
  return "F";
}

export function getScore(scores, studentId, subject) {
  return scores[studentId]?.[subject] ?? { ca: 0, exam: 0 };
}

export function getTotal(scores, studentId, subject) {
  const score = getScore(scores, studentId, subject);
  return Number(score.ca) + Number(score.exam);
}
