ALTER TABLE public.school_settings
  ADD COLUMN IF NOT EXISTS promotion_policy jsonb NOT NULL DEFAULT
  '{
    "passMark": 40,
    "disciplinaryReviewFailedAt": 5,
    "compulsorySubjects": ["English Language", "Mathematics"],
    "classes": {
      "jss1": { "subjectCount": 10, "minimumPasses": 7, "repeatAtFailed": 4 },
      "jss2": { "subjectCount": 10, "minimumPasses": 7, "repeatAtFailed": 4 },
      "jss3": { "subjectCount": 10, "minimumPasses": 8, "repeatAtFailed": 3 },
      "ss1": { "subjectCount": 10, "minimumPasses": 7, "repeatAtFailed": 4 },
      "ss2": { "subjectCount": 10, "minimumPasses": 7, "repeatAtFailed": 4 },
      "ss3": { "finalYearReview": true }
    },
    "ss3GraduationRequirements": "",
    "ss3ExternalExamRequirements": ""
  }'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'school_settings'
      AND policyname = 'Admins can update school promotion policy'
  ) THEN
    CREATE POLICY "Admins can update school promotion policy"
      ON public.school_settings
      FOR UPDATE
      TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.profiles
          WHERE profiles.id = auth.uid()
            AND profiles.role = 'admin'
        )
      )
      WITH CHECK (
        EXISTS (
          SELECT 1 FROM public.profiles
          WHERE profiles.id = auth.uid()
            AND profiles.role = 'admin'
        )
      );
  END IF;
END
$$;
