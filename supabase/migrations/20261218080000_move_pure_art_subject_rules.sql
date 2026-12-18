-- Keep subjects for the Pure Art department out of Science report cards.
WITH target_subjects AS (
  SELECT id
  FROM subjects
  WHERE lower(btrim(name)) IN (
    'financial accounting',
    'government',
    'literature',
    'literature in english'
  )
)
DELETE FROM department_subjects ds
USING target_subjects ts
WHERE ds.subject_id = ts.id
  AND ds.department = 'science';

-- Add the subject/class mappings to Pure Art only.
INSERT INTO department_subjects (class_id, subject_id, department)
SELECT cs.class_id, cs.subject_id, 'pure_art'
FROM class_subjects cs
JOIN subjects s ON s.id = cs.subject_id
WHERE lower(btrim(s.name)) IN (
  'financial accounting',
  'government',
  'literature',
  'literature in english'
)
ON CONFLICT DO NOTHING;
