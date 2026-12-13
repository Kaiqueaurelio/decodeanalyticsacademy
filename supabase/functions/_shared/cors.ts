/**
 * Decode Analytics Academy - CORS Configuration
 * v6.9.6
 *
 * Keep this list explicit. A wildcard for every hosted domain would let an
 * unrelated page make credentialed requests to privileged functions.
 */
const ALLOWED_ORIGINS = new Set([
  // Lovable
  'https://decodeanalyticsacademy.lovable.app',
  'https://id-preview--4dd1aec2-9175-4ae9-9401-8637f1ffe1a2.lovable.app',

  // Vercel stable project domains
  'https://decodeanalyticsacademy.vercel.app',
  'https://decodeanalyticsacademy-decode-analytics-s-projects.vercel.app',
  'https://decodeanalyticsacademy-git-main-decode-analytics-s-projects.vercel.app',

  // Custom production domain
  'https://decodeanalyticsacademy.com.br',
  'https://www.decodeanalyticsacademy.com.br',

  // Local development
  'http://localhost:8080',
  'http://localhost:5173',
  'http://127.0.0.1:8080',
]);

/**
 * Verifica se a origem termina com um sufixo permitido (previews da plataforma).
 */
const ALLOWED_SUFFIXES = [
  '.lovable.app',
  '.lovableproject.com',
  '.lovableproject-dev.com',
];

export function isAllowedOrigin(origin: string | null): boolean {
  if (!origin) return false;
  if (ALLOWED_ORIGINS.has(origin)) return true;

  try {
    const url = new URL(origin);
    const hostname = url.hostname;
    return ALLOWED_SUFFIXES.some(suffix => hostname.endsWith(suffix));
  } catch {
    return false;
  }
}

/**
 * Retorna headers CORS baseados na origem da requisição.
 * Origens não cadastradas não recebem Access-Control-Allow-Origin.
 */
export function getCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('origin');
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Expose-Headers': 'X-AI-Provider',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };

  if (origin && isAllowedOrigin(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }

  return headers;
}
