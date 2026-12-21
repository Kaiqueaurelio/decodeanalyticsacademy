# AGENTS.md

- Apostila review access lives in `public.apostila_reviewers` (checked via `is_reviewer()`), never in `app_role`; why: adding enum values can't be used in the same migration and reviewers must stay distinct from admins.
- Ella chat (`ella-chat`) is NVIDIA-only (Nemotron 3.5 Lightning primeiro, GLM 5.3 Flash como reserva com teto curto, key in the `NVIDIA_API_KEY` secret); the other text AI functions share `supabase/functions/_shared/ai-provider.ts` (NVIDIA-only; Google/Lovable reserves were removed on 2026-12-15 and their keys are not read). The old `ai_provider`/`preferGoogle` app setting is no longer read by any function.
- Answer keys (`correct_answer`, `explanation`) are never column-readable by students; reveal only through SECURITY DEFINER RPCs; why: prevents gabarito leaks.
- Frontend/UI work: consult Modern Web Guidance (GoogleChrome/modern-web-guidance, skill installed for the agent) before implementing HTML/CSS/client JS patterns; telemetry opted out via `.mwgrc`.
