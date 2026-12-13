# AGENTS.md

- Apostila review access lives in `public.apostila_reviewers` (checked via `is_reviewer()`), never in `app_role`; why: adding enum values can't be used in the same migration and reviewers must stay distinct from admins.
- Ella chat (`ella-chat`) is NVIDIA-only (GLM 5.3 Flash → Nemotron 3.5 Lightning, key in the `NVIDIA_API_KEY` secret); the other text AI functions share `supabase/functions/_shared/ai-provider.ts` (NVIDIA first, then Google/Lovable only if their keys exist). The old `ai_provider`/`preferGoogle` app setting is no longer read by any function.
- Answer keys (`correct_answer`, `explanation`) are never column-readable by students; reveal only through SECURITY DEFINER RPCs; why: prevents gabarito leaks.

- Tables/RPCs present in production but missing from generated types (save_apostila, notebooks, content_revision) are accessed via `src/lib/untyped-supabase.ts`; why: generated types come from the Cloud DB, which lacks them.
