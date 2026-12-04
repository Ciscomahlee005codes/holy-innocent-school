export const DEFAULT_PROMOTION_POLICY = {
  passMark: 40,
  disciplinaryReviewFailedAt: 5,
  compulsorySubjects: ["English Language", "Mathematics"],
  classes: {
    jss1: { subjectCount: 10, minimumPasses: 7, repeatAtFailed: 4 },
    jss2: { subjectCount: 10, minimumPasses: 7, repeatAtFailed: 4 },
    jss3: { subjectCount: 10, minimumPasses: 8, repeatAtFailed: 3 },
    ss1: { subjectCount: 10, minimumPasses: 7, repeatAtFailed: 4 },
    ss2: { subjectCount: 10, minimumPasses: 7, repeatAtFailed: 4 },
    ss3: { finalYearReview: true },
  },
  ss3GraduationRequirements: "",
  ss3ExternalExamRequirements: "",
};

const CLASS_KEYS = {
  JSS1: "jss1",
  JSS2: "jss2",
  JSS3: "jss3",
  SS1: "ss1",
  SSS1: "ss1",
  SS2: "ss2",
  SSS2: "ss2",
  SS3: "ss3",
  SSS3: "ss3",
};

export function normalizePromotionPolicy(value) {
  const saved = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const savedClasses = saved.classes && typeof saved.classes === "object" ? saved.classes : {};

  return {
    ...DEFAULT_PROMOTION_POLICY,
    ...saved,
    compulsorySubjects: DEFAULT_PROMOTION_POLICY.compulsorySubjects,
    classes: Object.fromEntries(
      Object.entries(DEFAULT_PROMOTION_POLICY.classes).map(([key, defaultRule]) => [
        key,
        { ...defaultRule, ...(savedClasses[key] && typeof savedClasses[key] === "object" ? savedClasses[key] : {}) },
      ])
    ),
    ss3GraduationRequirements:
      typeof saved.ss3GraduationRequirements === "string" ? saved.ss3GraduationRequirements : "",
    ss3ExternalExamRequirements:
      typeof saved.ss3ExternalExamRequirements === "string" ? saved.ss3ExternalExamRequirements : "",
  };
}

export function validatePromotionPolicy(policy) {
  if (!Number.isInteger(policy.passMark) || policy.passMark < 0 || policy.passMark > 100) {
    return "Pass mark must be a whole number from 0 to 100.";
  }
  if (!Number.isInteger(policy.disciplinaryReviewFailedAt) || policy.disciplinaryReviewFailedAt < 1) {
    return "The disciplinary review threshold must be at least one failed subject.";
  }

  for (const [key, rule] of Object.entries(policy.classes)) {
    if (key === "ss3") continue;
    if (!Number.isInteger(rule.subjectCount) || rule.subjectCount < 1) {
      return "Each class must have at least one configured subject.";
    }
    if (!Number.isInteger(rule.minimumPasses) || rule.minimumPasses < 1 || rule.minimumPasses > rule.subjectCount) {
      return "Minimum passes must be between 1 and the configured subject count.";
    }
    if (!Number.isInteger(rule.repeatAtFailed) || rule.repeatAtFailed < 1 || rule.repeatAtFailed > rule.subjectCount) {
      return "The repetition threshold must be between 1 and the configured subject count.";
    }
  }
  return "";
}

function classKeyFor(name) {
  const key = String(name ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return CLASS_KEYS[key] ?? null;
}

function compulsorySubjectKey(name) {
  const subject = String(name ?? "").toLowerCase().replace(/[^a-z]/g, "");
  if (subject === "english" || subject === "englishlanguage") return "english";
  if (subject === "mathematics" || subject === "maths") return "mathematics";
  return null;
}

function decision(status, label, detail, counts = {}) {
  return { status, label, detail, ...counts };
}

export function getPromotionDecision({
  className,
  rows,
  missingSubjects = [],
  expectedSubjectCount,
  policy,
  policyError = "",
}) {
  if (!policy) {
    return decision("pending", "Decision unavailable", policyError || "Promotion policy is still loading.");
  }

  const key = classKeyFor(className);
  if (!key) {
    return decision("policy-configuration", "Policy not configured", `No promotion rule is configured for ${className || "this class"}.`);
  }

  const rule = policy.classes[key];
  if (!rule) {
    return decision("policy-configuration", "Policy not configured", `No promotion rule is configured for ${className}.`);
  }

  const scoredRows = rows.filter((row) => row.total != null && Number.isFinite(Number(row.total)));
  const passedRows = scoredRows.filter((row) => Number(row.total) >= policy.passMark);
  const failedRows = scoredRows.filter((row) => Number(row.total) < policy.passMark);
  const counts = {
    passed: passedRows.length,
    failed: failedRows.length,
    totalSubjects: expectedSubjectCount,
    passMark: policy.passMark,
  };

  if (key !== "ss3" && expectedSubjectCount !== rule.subjectCount) {
    return decision(
      "policy-configuration",
      "Policy needs review",
      `This class has ${expectedSubjectCount} configured subjects, but its promotion policy is set for ${rule.subjectCount}. Update the policy or class subjects.`,
      counts
    );
  }

  const unresolved = new Set(missingSubjects);
  rows.filter((row) => row.total == null).forEach((row) => unresolved.add(row.subject));
  const unresolvedCount = unresolved.size;
  if (unresolvedCount > 0 || scoredRows.length !== expectedSubjectCount) {
    return decision(
      "pending",
      "Decision pending",
      `Results are incomplete. ${unresolvedCount} subject result(s) are missing approval or a score.`,
      counts
    );
  }

  const missingCompulsory = policy.compulsorySubjects.filter(
    (required) => !rows.some((row) => compulsorySubjectKey(row.subject) === compulsorySubjectKey(required))
  );
  if (key !== "ss3" && missingCompulsory.length > 0) {
    return decision(
      "policy-configuration",
      "Policy needs review",
      `The class results do not include required compulsory subject(s): ${missingCompulsory.join(", ")}.`,
      counts
    );
  }

  const failedCompulsory = failedRows.filter((row) => compulsorySubjectKey(row.subject) != null);
  const repeatsByPolicy =
    key !== "ss3" &&
    (failedRows.length >= rule.repeatAtFailed ||
      passedRows.length < rule.minimumPasses ||
      failedCompulsory.length > 0);

  if (failedRows.length >= policy.disciplinaryReviewFailedAt) {
    const additionalDecision = repeatsByPolicy ? " The student also meets the repetition rule." : "";
    return decision(
      "disciplinary-review",
      "Disciplinary review required",
      `${failedRows.length} subjects are below the pass mark. This is a referral for management review only; it is not an expulsion decision.${additionalDecision}`,
      counts
    );
  }

  if (key === "ss3") {
    const graduationRequirement = policy.ss3GraduationRequirements.trim();
    const externalExamRequirement = policy.ss3ExternalExamRequirements.trim();
    const requirements = [
      graduationRequirement ? `Graduation: ${graduationRequirement}` : "Graduation requirements have not been configured.",
      externalExamRequirement
        ? `External examinations: ${externalExamRequirement}`
        : "External examination requirements have not been configured.",
    ];
    return decision(
      "final-year-review",
      "Final-year review required",
      `SS3 uses separate graduation and external examination requirements. Management must confirm the final outcome. ${requirements.join(" ")}`,
      counts
    );
  }

  if (repeatsByPolicy) {
    const reasons = [];
    if (failedRows.length >= rule.repeatAtFailed) {
      reasons.push(`${failedRows.length} failed subjects meets the repetition threshold of ${rule.repeatAtFailed}`);
    } else if (passedRows.length < rule.minimumPasses) {
      reasons.push(`only ${passedRows.length} subjects passed; ${rule.minimumPasses} are required`);
    }
    if (failedCompulsory.length > 0) {
      reasons.push(`compulsory subject(s) not passed: ${failedCompulsory.map((row) => row.subject).join(", ")}`);
    }
    return decision("repeat", "Repeat class", `${reasons.join("; ")}.`, counts);
  }

  return decision(
    "promoted",
    "Eligible for promotion",
    `The student passed at least ${rule.minimumPasses} subjects, remained below the repetition threshold, and passed English Language and Mathematics.`,
    counts
  );
}
