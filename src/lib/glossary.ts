/** Extrai termos reais da seção Glossário do conteúdo (tabela ou lista). */
export function extractGlossaryTerms(content: string): { front: string; back: string }[] {
  if (!content) return [];
  const lines = content.replace(/<[^>]+>/g, '\n').split('\n');
  const start = lines.findIndex((l) => /^#{0,6}\s*.*gloss[aá]rio/i.test(l.trim()));
  if (start === -1) return [];
  const out: { front: string; back: string }[] = [];
  const seen = new Set<string>();
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (/^#{1,3}\s+\S/.test(line) && !/gloss/i.test(line)) break;
    if (/^[\s|:-]+$/.test(line)) continue;
    let front = ''; let back = '';
    const cells = line.split('|').map((c) => c.trim().replace(/\*\*/g, '')).filter(Boolean);
    if (cells.length >= 2 && !/^[\s|:-]+$/.test(line) && !/^-+$/.test(cells[0].replace(/\|/g,'')) && !/^(termo|conceito)$/i.test(cells[0])) {
      [front, back] = [cells[0], cells.slice(1).join(' — ')];
    } else {
      const m = line.replace(/^[-*+]\s*/, '').match(/^\*{0,2}([^:*]{2,80})\*{0,2}\s*[:—-]\s*(.{4,})$/);
      if (m) [front, back] = [m[1].replace(/\*/g, '').trim(), m[2].trim()];
    }
    const key = front.toLowerCase();
    if (front && back && !seen.has(key)) { seen.add(key); out.push({ front, back }); }
    if (out.length >= 30) break;
  }
  return out;
}
