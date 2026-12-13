export interface ImportedApostila {
  title: string;
  content: string;
}

export const IMPORT_ACCEPT = '.md,.markdown,.txt,.html,.htm,.json';
export const IMPORT_MAX_BYTES = 2 * 1024 * 1024;

function titleFromFilename(name: string): string {
  return name
    .replace(/\.[^.]+$/, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .slice(0, 100);
}

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

export function htmlToMarkdown(html: string): string {
  const withoutScripts = html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '');
  const converted = withoutScripts
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, '\n# $1\n')
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, '\n## $1\n')
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, '\n### $1\n')
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '\n- $1')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, '');
  return decodeEntities(converted).replace(/\n{3,}/g, '\n\n').trim();
}

export function parseImportedApostila(fileName: string, raw: string): ImportedApostila {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  let content = raw.trim();
  let title = '';

  if (ext === 'html' || ext === 'htm') {
    content = htmlToMarkdown(raw);
  } else if (ext === 'json') {
    const data = JSON.parse(raw) as Record<string, unknown>;
    if (typeof data.title === 'string') title = data.title.trim();
    if (typeof data.content === 'string') {
      content = data.content.trim();
    } else if (Array.isArray(data.pages)) {
      content = data.pages
        .map((page) => {
          const p = page as Record<string, unknown>;
          const pageTitle = typeof p.title === 'string' ? `## ${p.title}\n\n` : '';
          const pageContent = typeof p.content === 'string' ? p.content : '';
          return `${pageTitle}${pageContent}`.trim();
        })
        .filter(Boolean)
        .join('\n\n');
    } else {
      throw new Error('JSON sem campo "content" ou "pages".');
    }
  } else if (!['md', 'markdown', 'txt'].includes(ext)) {
    throw new Error('Formato não suportado. Use .md, .txt, .html ou .json.');
  }

  if (!content) throw new Error('O arquivo está vazio.');

  if (!title) {
    const heading = content.match(/^#\s+(.+)$/m);
    title = heading ? heading[1].trim().slice(0, 100) : titleFromFilename(fileName);
  }

  return { title, content };
}

export async function readImportedApostila(file: File): Promise<ImportedApostila> {
  if (file.size > IMPORT_MAX_BYTES) {
    throw new Error('Arquivo maior que 2 MB. Divida o conteúdo em partes menores.');
  }
  const raw = await file.text();
  return parseImportedApostila(file.name, raw);
}
