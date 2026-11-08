# AGENTS.md

- Apostila review access lives in `public.apostila_reviewers` (checked via `is_reviewer()`), never in `app_role`; why: adding enum values can't be used in the same migration and reviewers must stay distinct from admins.
- Ella's AI providers are an ordered fallback list in `ella-chat` (NVIDIA → Google → Lovable AI Gateway); why: any single provider/model can retire or rate-limit without taking Ella down.
- Answer keys (`correct_answer`, `explanation`) are never column-readable by students; reveal only through SECURITY DEFINER RPCs; why: prevents gabarito leaks.
