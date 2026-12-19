/**
 * Detecção conservadora de contas de teste/demo para a Administração.
 *
 * Serve só para MARCAR e OCULTAR por padrão nas listagens de alunos —
 * nunca apaga nem bloqueia nada. Critérios estreitos de propósito: um aluno
 * real não pode sumir da lista por heurística frouxa.
 */
export interface TestAccountCandidate {
  full_name?: string | null;
  email?: string | null;
  ra?: string | null;
}

const NAME_PATTERN = /(^|[\s[(])teste([\s\])]|$)|test\s*bot|conta\s+de\s+teste|usu[aá]rio\s+teste/i;
const EMAIL_PATTERN = /(^|[._+-])(teste|test|demo|exemplo)([._+-]|@)|teste\.evasive|@example\.(com|org|net)$|@teste\./i;
const RA_PATTERN = /^(teste|test|demo)$/i;

export function isTestAccount(candidate: TestAccountCandidate): boolean {
  const name = (candidate.full_name || '').trim();
  const email = (candidate.email || '').trim().toLowerCase();
  const ra = (candidate.ra || '').trim();
  if (name && NAME_PATTERN.test(name)) return true;
  if (email && EMAIL_PATTERN.test(email)) return true;
  if (ra && RA_PATTERN.test(ra)) return true;
  return false;
}
