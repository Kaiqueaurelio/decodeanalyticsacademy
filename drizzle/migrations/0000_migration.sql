GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_notes TO authenticated;
GRANT ALL ON public.student_notes TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.apostila_lesson_notes TO authenticated;
GRANT ALL ON public.apostila_lesson_notes TO service_role;
ALTER TABLE public.student_notes DROP CONSTRAINT IF EXISTS student_notes_chapter_id_fkey;
DROP POLICY IF EXISTS "Users can manage their own notes" ON public.student_notes;
CREATE POLICY "Users can manage their own notes" ON public.student_notes FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);