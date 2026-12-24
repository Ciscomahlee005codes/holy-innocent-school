CREATE TEMP TABLE senior_department_roster (
  roster_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  class_key text NOT NULL,
  full_name text NOT NULL,
  department text NOT NULL
);

INSERT INTO senior_department_roster (class_key, full_name, department) VALUES
  ('ss2', 'Agbo Celestina Chisomdi', 'science'),
  ('ss2', 'Ani Esther Chidinma', 'science'),
  ('ss2', 'Anih Wisdom Kamsiyochukwu', 'science'),
  ('ss2', 'Edeh Blessing Chidaram', 'science'),
  ('ss2', 'Edeh Emmanuel Chidiebere', 'science'),
  ('ss2', 'Edeh Emmanuel Chukwumerie', 'science'),
  ('ss2', 'Edeh Michael Chukwunonso', 'science'),
  ('ss2', 'Ezeabug Blessing Ozioma', 'science'),
  ('ss2', 'Lazarus Rejoice Chinyerechi', 'science'),
  ('ss2', 'Nnaji Destiny Chidera', 'science'),
  ('ss2', 'Nnamani Louisa Ujunwa', 'science'),
  ('ss2', 'Nnamani Chiderack Anachukwu', 'science'),
  ('ss2', 'Nneji Delight Chinonso', 'science'),
  ('ss2', 'Nnona Maryanna Mmesoma', 'science'),
  ('ss2', 'Nwachukwu Victor Chinonso', 'science'),
  ('ss2', 'Nwatu George Kelechi', 'science'),
  ('ss2', 'Nwatu Peter Chinedu', 'science'),
  ('ss2', 'Nwatu Paul Chidubem', 'science'),
  ('ss2', 'Okenwa Juliet Chinonye', 'science'),
  ('ss2', 'Ohonowo Favour Chiamaka', 'science'),
  ('ss2', 'Ozoemena Wisdom Chinageme', 'science'),
  ('ss2', 'Richard Faith Kamsiyochukwu', 'science'),
  ('ss2', 'Anih Marycynthia Mmesoma', 'commercial_art'),
  ('ss2', 'Anih Favour Chiamaka', 'commercial_art'),
  ('ss2', 'Edeh Miracle Chinenye', 'commercial_art'),
  ('ss2', 'Jude Esther Chidinma', 'commercial_art'),
  ('ss2', 'Nnamani Philomena Chidinma', 'commercial_art'),
  ('ss2', 'Nnamani Benjamin Onyebuchi', 'commercial_art'),
  ('ss2', 'Nwatu Emmanuel Ogechima', 'commercial_art'),
  ('ss2', 'Nweke Marycynthia Chika', 'commercial_art'),
  ('ss2', 'Nwobodo Janfiella Kosarachi', 'commercial_art'),
  ('ss2', 'Nwobodo Precious Chidinma', 'commercial_art'),
  ('ss2', 'Ogbonna Peace Chidinma', 'commercial_art'),
  ('ss2', 'Okenwa Patience Chinazo', 'commercial_art'),
  ('ss2', 'Onovo Jacinta Elechukwu', 'commercial_art'),
  ('ss2', 'Anih Scholastica Chizoram', 'pure_art'),
  ('ss2', 'Ani Innocent Chidubem', 'pure_art'),
  ('ss2', 'Edeh Perpetual IfunanyaChukwukwu', 'pure_art'),
  ('ss2', 'Ezen Gift Chinonye', 'pure_art'),
  ('ss2', 'Nnamani Charity Chisom', 'pure_art'),
  ('ss2', 'Nnamani Precious Chidinma', 'pure_art'),
  ('ss2', 'Nnam Benedict Ifenna', 'pure_art'),
  ('ss2', 'Nnamani Rachael Chinwendu', 'pure_art'),
  ('ss2', 'Nnamani Christian Chigozie', 'pure_art'),
  ('ss2', 'Nwatu Christabel Ijeberachi', 'pure_art'),
  ('ss2', 'Nwatu Rejoice Onyematuruchi', 'pure_art'),
  ('ss2', 'Nwobodo Benjamin Chukwumemeka', 'pure_art'),
  ('ss2', 'Nwene Francis Sunday', 'pure_art'),
  ('ss2', 'Nwankwo Favour Nkasiobi', 'pure_art'),
  ('ss2', 'Okenwa Deborah Ogechukwu', 'pure_art'),
  ('ss3', 'Aneke Beatrice Chizoom', 'science'),
  ('ss3', 'Ani Florence Ifunanya', 'science'),
  ('ss3', 'Chidi Miracle Chukwumemerie', 'science'),
  ('ss3', 'Edeh Rejoice Mmesoma', 'science'),
  ('ss3', 'Ejiofor Samuel Chidera', 'science'),
  ('ss3', 'Nnaji Paschaline Chisom', 'science'),
  ('ss3', 'Nwatu Perpetual Ifebuche', 'science'),
  ('ss3', 'Orji Jacinta Ifunanya', 'science'),
  ('ss3', 'Anike Anastasia Ginika', 'commercial_art'),
  ('ss3', 'Nnaji Favour Amarachi', 'commercial_art'),
  ('ss3', 'Nwonu Solomon Chidera', 'commercial_art'),
  ('ss3', 'Okoye Nancy Chiemerie', 'commercial_art'),
  ('ss3', 'Ani Divine Amarachi', 'pure_art'),
  ('ss3', 'Aninweze Promise Ozioma', 'pure_art'),
  ('ss3', 'Nnaji Peter Chigozie', 'pure_art'),
  ('ss3', 'Nnam Mary Chinecherem', 'pure_art'),
  ('ss3', 'Nnamani Emmanuel Chidera', 'pure_art'),
  ('ss3', 'Nnamani Marycynthia Nzubechukwu', 'pure_art'),
  ('ss3', 'Onovo Peace Chiamaka', 'pure_art'),
  ('ss3', 'Onwe Francisca Chioma', 'pure_art');

DO $$
DECLARE
  unmatched text;
BEGIN
  WITH roster_keys AS (
    SELECT
      roster_id,
      class_key,
      full_name,
      department,
      array_to_string(
        ARRAY(
          SELECT token
          FROM regexp_split_to_table(
            regexp_replace(lower(full_name), '[^[:alnum:]]+', ' ', 'g'),
            '\s+'
          ) AS parts(token)
          WHERE token <> ''
          ORDER BY token
        ),
        ' '
      ) AS name_key
    FROM senior_department_roster
  ),
  class_keys AS (
    SELECT
      id,
      regexp_replace(lower(name), '[^a-z0-9]', '', 'g') AS name_key
    FROM public.classes
  ),
  student_keys AS (
    SELECT
      id,
      class_id,
      array_to_string(
        ARRAY(
          SELECT token
          FROM regexp_split_to_table(
            regexp_replace(lower(full_name), '[^[:alnum:]]+', ' ', 'g'),
            '\s+'
          ) AS parts(token)
          WHERE token <> ''
          ORDER BY token
        ),
        ' '
      ) AS name_key
    FROM public.students
  ),
  match_counts AS (
    SELECT
      r.roster_id,
      r.full_name,
      count(s.id) AS student_count
    FROM roster_keys r
    LEFT JOIN class_keys c
      ON (r.class_key = 'ss2' AND c.name_key IN ('ss2', 'sss2', 'seniorsecondary2', 'seniorsecondaryschool2'))
      OR (r.class_key = 'ss3' AND c.name_key IN ('ss3', 'sss3', 'seniorsecondary3', 'seniorsecondaryschool3'))
    LEFT JOIN student_keys s
      ON s.class_id = c.id
      AND s.name_key = r.name_key
    GROUP BY r.roster_id, r.full_name
  )
  SELECT string_agg(format('%s (%s matches)', full_name, student_count), '; ')
    INTO unmatched
  FROM match_counts
  WHERE student_count <> 1;

  IF unmatched IS NOT NULL THEN
    RAISE WARNING 'SS2/SS3 department roster entries that did not match exactly one student: %', unmatched;
  END IF;
END
$$;

WITH roster_keys AS (
  SELECT
    roster_id,
    class_key,
    department,
    array_to_string(
      ARRAY(
        SELECT token
        FROM regexp_split_to_table(
          regexp_replace(lower(full_name), '[^[:alnum:]]+', ' ', 'g'),
          '\s+'
        ) AS parts(token)
        WHERE token <> ''
        ORDER BY token
      ),
      ' '
    ) AS name_key
  FROM senior_department_roster
),
class_keys AS (
  SELECT
    id,
    regexp_replace(lower(name), '[^a-z0-9]', '', 'g') AS name_key
  FROM public.classes
),
student_keys AS (
  SELECT
    id,
    class_id,
    array_to_string(
      ARRAY(
        SELECT token
        FROM regexp_split_to_table(
          regexp_replace(lower(full_name), '[^[:alnum:]]+', ' ', 'g'),
          '\s+'
        ) AS parts(token)
        WHERE token <> ''
        ORDER BY token
      ),
      ' '
    ) AS name_key
  FROM public.students
),
candidate_matches AS (
  SELECT
    r.roster_id,
    s.id AS student_id,
    r.department
  FROM roster_keys r
  JOIN class_keys c
    ON (r.class_key = 'ss2' AND c.name_key IN ('ss2', 'sss2', 'seniorsecondary2', 'seniorsecondaryschool2'))
    OR (r.class_key = 'ss3' AND c.name_key IN ('ss3', 'sss3', 'seniorsecondary3', 'seniorsecondaryschool3'))
  JOIN student_keys s
    ON s.class_id = c.id
    AND s.name_key = r.name_key
),
unique_matches AS (
  SELECT roster_id, student_id, department
  FROM (
    SELECT
      candidate_matches.*,
      count(*) OVER (PARTITION BY roster_id) AS match_count
    FROM candidate_matches
  ) AS ranked_matches
  WHERE match_count = 1
)
UPDATE public.students AS student
SET department = mapped.department
FROM unique_matches AS mapped
WHERE student.id = mapped.student_id
  AND student.department IS DISTINCT FROM mapped.department;

DROP TABLE senior_department_roster;
