/**
 * Links reais validados em 19/12/2026 (HTTP 200 + título conferido na página)
 * para os 6 cursos do catálogo que estavam sem link no banco.
 * Só entra quando o cadastro não tem link real; se o admin cadastrar outro
 * link válido, o do banco manda. Carga/certificado: só o confirmado na
 * página oficial; o resto fica "confirmar no site do curso".
 */
export type ValidatedCourseLink = {
  provider: string;
  realTitle: string;
  link_url: string;
  workload: string;
};

const VALIDATED: Record<string, ValidatedCourseLink> = {
  'python para analise de dados': {
    provider: 'Microsoft Learn',
    realTitle: 'Explorar e analisar dados com o Python',
    link_url: 'https://learn.microsoft.com/pt-br/training/modules/explore-analyze-data-with-python/',
    workload: '1h',
  },
  'sql e banco de dados essencial': {
    provider: 'Microsoft Learn',
    realTitle: 'Consultar e modificar dados com Transact-SQL',
    link_url: 'https://learn.microsoft.com/pt-br/training/paths/get-started-querying-with-transact-sql',
    workload: '5h48',
  },
  'fundamentos de inteligencia artificial': {
    provider: 'Microsoft Learn',
    realTitle: 'Introdução à IA',
    link_url: 'https://learn.microsoft.com/pt-br/training/modules/get-started-with-ai/',
    workload: 'confirmar no site',
  },
  'programacao web com html css e javascript': {
    provider: 'Microsoft Learn',
    realTitle: 'Introdução ao desenvolvimento para a Web usando Visual Studio Code',
    link_url: 'https://learn.microsoft.com/pt-br/training/modules/get-started-with-web-development/',
    workload: 'confirmar no site',
  },
  'introducao a redes de computadores': {
    provider: 'Cisco Networking Academy',
    realTitle: 'Conceitos Básicos de Redes',
    link_url: 'https://www.netacad.com/pt/courses/networking-basics?courseLang=pt-BR',
    workload: '22h',
  },
  'seguranca digital para iniciantes': {
    provider: 'Cisco Networking Academy',
    realTitle: 'Introdução à Cibersegurança',
    link_url: 'https://www.netacad.com/pt/courses/introduction-to-cybersecurity?courseLang=pt-BR',
    workload: '6h',
  },
};

function normalizeTitle(title: string): string {
  return (title || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function validatedCourseLink(title: string): ValidatedCourseLink | null {
  return VALIDATED[normalizeTitle(title)] ?? null;
}

/** Aplica o link validado só quando o cadastro está sem link real. */
export function withValidatedCourseLink<T extends { title: string; link_url?: string | null; provider?: string; workload?: string; description?: string }>(
  course: T,
  hasRealLink: (link: string | null | undefined) => boolean,
): T {
  if (hasRealLink(course.link_url)) return course;
  const validated = validatedCourseLink(course.title);
  if (!validated) return course;
  return {
    ...course,
    provider: validated.provider,
    link_url: validated.link_url,
    workload: validated.workload,
    description: `Curso oficial gratuito: ${validated.realTitle} (${validated.provider}). ${course.description || ''}`.trim(),
  };
}
