DROP POLICY IF EXISTS "Users manage own simulado answers" ON public.weekly_simulado_answers;
REVOKE INSERT, UPDATE, DELETE ON public.weekly_simulado_answers FROM authenticated, anon;
REVOKE SELECT ON public.weekly_simulado_answers FROM authenticated, anon;
GRANT SELECT (id, simulado_id, user_id, question_index, exercise_id, apostila_id, subject, question, options, selected_answer, is_correct, answered_at, created_at) ON public.weekly_simulado_answers TO authenticated;
GRANT ALL ON public.weekly_simulado_answers TO service_role;