import { useState, useMemo, useEffect, type ComponentProps } from 'react';
import { Check, Copy, Volume2, Info, Lightbulb, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import DOMPurify from 'dompurify';
import { AppImage } from '@/components/ui/app-image';
import { highlightCode } from '@/lib/shiki-highlighter';
import { cn } from '@/lib/utils';
import { renderMathToHTML } from '@/lib/math-render';
import { fixKnownAccents, isSubstantialDuplicateContent, normalizeMarkdownEscapes, normalizeRichContent, normalizeSectionTitle } from '@/lib/content-formatting';
import { ProfessionalAudioPlayer } from './ProfessionalAudioPlayer';
import { AudioQuizSystem } from './AudioQuizSystem';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

const MATH_TOKEN_PREFIX = '__DECODE_MATH_';
const HTML_TABLE_TOKEN_PREFIX = '__DECODE_HTML_TABLE_';

function stripControlCharacters(value: string): string {
  return Array.from(value).filter((char) => {
    const code = char.charCodeAt(0);
    return code >= 0x20 && code !== 0x7f;
  }).join('');
}

/**
 * Limpa marcadores markdown inline (negrito, itálico, código inline, links etc.)
 * mantendo o texto puro. NÃO toca em blocos especiais (já extraídos antes).
 */
function cleanInlineText(input: string): string {
  if (!input) return '';
  return input
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
    .replace(/\*{3}([^*]+)\*{3}/g, '$1')
    .replace(/_{3}([^_]+)_{3}/g, '$1')
    .replace(/\*{2}([^*]+)\*{2}/g, '$1')
    .replace(/_{2}([^_]+)_{2}/g, '$1')
    .replace(/(?<![*\w])\*(?!\s)([^*\n]+?)\*(?!\w)/g, '$1')
    .replace(/(?<![_\w])_(?!\s)([^_\n]+?)_(?!\w)/g, '$1')
    .replace(/==([^=]+)==/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/^\s*#{1,6}\s+/gm, '');
}

const SUPERSCRIPT_DIGITS: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
  '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
};

function toSuperscript(value: string): string {
  return value.split('').map((digit) => SUPERSCRIPT_DIGITS[digit] || digit).join('');
}

/** Corrige apenas fórmulas simples que perderam o sobrescrito durante a importação. */
function normalizePlainMathExpressions(value: string): string {
  return value
    // Forma legada observada no material: `2 � L=2 b` representa L = 2^b.
    .replace(/2\s*(?:�|\uFFFD)\s*L\s*=\s*2\s*b/gi, 'L = 2ᵇ')
    .replace(/\bL\s*=\s*2\s*b\b/gi, 'L = 2ᵇ')
    .replace(/(\b\d+\s+bits?\s*:\s*)2\s+(1|2|3|8|12)\b/gi, (_match, prefix: string, exponent: string) => `${prefix}2${toSuperscript(exponent)}`)
    .replace(/\b2\s+(1|2|3|8|12)(?=\s*(?:=|níveis?|n[ií]veis?|$))/gi, (_match, exponent: string) => `2${toSuperscript(exponent)}`)
    // Remove apenas o marcador de substituição de encoding; o texto ao redor permanece.
    .replace(/\uFFFD/g, '');
}

/** Texto de heading exibido ao aluno; remove marcadores inválidos sem tocar no conteúdo salvo. */
function normalizeHeadingText(value: string): string {
  return normalizePlainMathExpressions(normalizeSectionTitle(cleanInlineText(normalizeRichContent(value))))
    .replace(/\uFFFD/g, '')
    // Alguns headings legados chegaram como `8Resolução`; separar só o prefixo numérico.
    .replace(/\s+#{1,6}\s*$/, '')
    .replace(/^(\d+)(?=[A-Za-zÀ-ÖØ-öø-ÿ])/u, '$1 ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Fórmulas, dimensões e rótulos de apoio não são seções editoriais. */
function shouldIncludeInToc(value: string): boolean {
  const text = normalizeHeadingText(value);
  if (!text || text.length < 3) return false;
  if (/^2[⁰¹²³⁴⁵⁶⁷⁸⁹]+$/u.test(text)) return false;
  if (/^\d+\s*bits?\s*[:=→-].*$/iu.test(text)) return false;
  if (/^\d+(?:\s*[×x*]\s*\d+){1,4}\s*$/u.test(text)) return false;
  if ([...text].every((char) => char === '/' || /^[\d\s⁰¹²³⁴⁵⁶⁷⁸⁹×x+−=<>.,:;()%→-]$/u.test(char))) return false;
  return true;
}

/**
 * Renderização inline rica: aceita formatação markdown comum e um subconjunto
 * seguro de HTML inline.
 */
export function safeUrl(raw: string): string {
  const url = stripControlCharacters(String(raw || '').trim())
    .replace(/&#(\d+);?/g, (_m, d) => String.fromCharCode(Number(d)));
  if (/^\s*(javascript|data|vbscript|file)\s*:/i.test(url)) return '#';
  if (/^(https?:|mailto:|tel:|\/|#|\.)/i.test(url)) return url;
  if (/^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(url)) return `https://${url}`;
  return '#';
}

/**
 * Sanitização robusta via DOMPurify para evitar XSS em conteúdos dinâmicos.
 */
function sanitizeHtml(html: string): string {
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: [
      'u', 'mark', 'sub', 'sup', 'span', 'div', 'strong', 'em', 'b', 'i', 's', 'small', 'br', 'a', 'p',
      'table', 'thead', 'tbody', 'tr', 'th', 'td', 'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
      'code', 'pre', 'blockquote', 'img', 'hr', 'math', 'mi', 'mo', 'mn', 'msup', 'msub', 'msubsup', 'mfrac', 'msqrt', 'mroot', 'mrow', 'mtext', 'mspace', 'semantics'
    ],
    ALLOWED_ATTR: ['style', 'class', 'href', 'target', 'rel', 'src', 'alt', 'width', 'height', 'align', 'data-float', 'data-mx', 'data-my', 'data-align', 'border', 'cellpadding', 'cellspacing', 'colspan', 'rowspan', 'start', 'value'],
    ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto|tel):|[^a-z]|[a-z+.-]+(?:[^a-z+.-:]|$))/i,
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus', 'onblur', 'formaction'],
  });
}

/**
 * Importadores legados às vezes salvam barra/asterisco em caracteres
 * exóticos (barra cheia ＼, set-minus ∖, asterisco ∗/＊) ou com
 * zero-width no meio — a tela mostra \A\ e * crus, mas as regexes
 * comuns não casam. Normaliza para os caracteres comuns antes de limpar.
 */
function normalizeExoticChars(value: string): string {
  return value
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[＼∖╲⧵ﹳ]/g, '\\')
    .replace(/[＊∗✱✳]/g, '*');
}

/** Placeholder editorial nunca vai para o aluno; frase fica limpa. */
function removeEditorialPlaceholders(value: string): string {
  return value
    .replace(/\[\s*nome a confirmar\s*\]/gi, '')
    // Só colapsa espaços internos: o recuo no início da linha é a
    // hierarquia da lista aninhada e não pode virar um espaço só.
    .replace(/(?<=\S)[ \t]{2,}/g, ' ')
    .replace(/ +([.,;:!?])/g, '$1');
}

/**
 * Chip legado barra+conteúdo curto+barra (\A\, \β\, \Y = λ(S,X)\, \A/P\,
 * \S0/0\, também com barra duplicada ou entidade &#92;): perde as barras.
 * Token curto de 1-3 letras/símbolo/expressão curta limpa; palavra pura
 * longa (comando LaTeX/caminho) e delimitador \(...\) ficam. Usado no
 * texto inline, em célula de tabela HTML e em título/sumário — os três
 * caminhos onde o chip vazava na tela.
 */
function cleanLegacyChips(value: string): string {
  // Math delimitado não é chip: matriz dentro de $$…$$/\(…\) fica intacta
  // para o KaTeX (antes \begin{bmatrix} virava colchete e quebrava).
  const mathChunks: string[] = [];
  value = value.replace(/\$\$[\s\S]*?\$\$|\\\([\s\S]*?\\\)/g, (m) => {
    mathChunks.push(m);
    return `\u0005${mathChunks.length - 1}\u0006`;
  });
  // Abertura órfã sem fechamento no fragmento ('**endereços MAC',
  // '**roteamento', '**máquinas não determinísticas'): protege pares
  // válidos da mesma linha e remove qualquer ** restante.
  value = (() => {
    // Não toca em cerca de código (ex.: ** de potência em Python).
    const fences: string[] = [];
    const withoutFences = value
      .replace(/\$\$[\s\S]*?\$\$|\\\([\s\S]*?\\\)/g, (m) => {
        fences.push(m);
        return `\u0003${fences.length - 1}\u0004`;
      })
      .replace(/(```|~~~)[\s\S]*?\1/g, (m) => {
      fences.push(m);
      return `\u0003${fences.length - 1}\u0004`;
    });
    const valid: string[] = [];
    const protectedValue = withoutFences.replace(/\*\*[^*\n]{1,300}?\*\*/g, (m) => {
      valid.push(m);
      return `\u0001${valid.length - 1}\u0002`;
    });
    return protectedValue
      .replace(/\*\*/g, '')
      .replace(/\u0001(\d+)\u0002/g, (_m, i: string) => valid[Number(i)] ?? '')
      .replace(/\u0003(\d+)\u0004/g, (_m, i: string) => fences[Number(i)] ?? '');
  })();
  const cleaned = normalizeExoticChars(value)
    .replace(/&#(?:92|x5c);/gi, '\\')
    // Lixo de importação (varredura 42/56): nunca vai para o aluno.
    .replace(/%%writefile[^\n<]*/gi, '')
    .replace(/\bconvert_to_text\b[^\n<]*/gi, '')
    .replace(/JSON-RENDER/g, '')
    .replace(/Conteúdo em processamento\.?/gi, '')
    .replace(/Comece a escrever aqui\.?/gi, '')
    // Mojibake comum de importação (Ãƒ = Ã, Ã© = é, Ã£ = ã, Ã§ = ç, Ã¡ = á)
    .replace(/Ãƒ/g, 'Ã').replace(/Ã©/g, 'é').replace(/Ã£/g, 'ã')
    .replace(/Ã§/g, 'ç').replace(/Ã¡/g, 'á').replace(/Ã³/g, 'ó')
    .replace(/Ã­/g, 'í').replace(/Ãª/g, 'ê').replace(/Ã´/g, 'ô')
    // LaTeX cru fora de math: \rightarrow, \times, \text{...}, bmatrix
    .replace(/\\begin\{(?:bmatrix|pmatrix|vmatrix|matrix)\}/g, '[')
    .replace(/\\end\{(?:bmatrix|pmatrix|vmatrix|matrix)\}/g, ']')
    .replace(/\\text\{([^}]*)\}/g, '$1')
    .replace(/\\(?:rightarrow|to)(?![A-Za-z])/g, '→')
    .replace(/\\leftarrow(?![A-Za-z])/g, '←')
    .replace(/\\times(?![A-Za-z])/g, '×')
    .replace(/\\cdot(?![A-Za-z])/g, '·')
    // Chip com espaços/tags entre barra e token: \ <span>T</span> \, <span>\T</span>\
    .replace(/(?<!\\\()\\\s*(?:<[^>]+>\s*)*([A-Za-z][A-Za-z0-9]{0,7}|[δΔλΣσΓ⊆⊂∈αβγθμπ≈≤≥≠∞→×·±√∅∀∃])(?:\s*<[^>]+>)*\s*\\(?![A-Za-z0-9_)])/g, '$1')
    // Chip com tags no meio: \<span>A</span>\, <span>\</span>A<span>\</span>
    // — perde as barras, mantém o conteúdo.
    .replace(/(?<!\\\()\\(?:<[^>]+>\s*)*([A-Za-z][A-Za-z0-9]{0,7}|[δΔλΣσΓ⊆⊂∈αβγθμπ≈≤≥≠∞→×·±√∅∀∃])(?:\s*<[^>]+>)*\\(?![A-Za-z0-9_])/g, '$1')
    .replace(/(?<!\\\()(?<![A-Za-z0-9_(])(?:<[^>]+>\s*)*\\(?:\s*<[^>]+>)*([A-Za-z][A-Za-z0-9]{0,7}|[δΔλΣσΓ⊆⊂∈αβγθμπ≈≤≥≠∞→×·±√∅∀∃])(?:<[^>]+>\s*)*\\(?:\s*<[^>]+>)*(?![A-Za-z0-9_])/g, '$1')
    // Símbolo com barra dos dois lados (\β\, \Γ\) perde as duas barras —
    // mas nunca dentro de delimitador math (\(...\) é extraído depois).
    .replace(/(?<!\\\()\\([δΔλΣσΓ⊆⊂∈αβγθμπ≈≤≥≠∞→×·±√∅∀∃])\\?(?!\))/g, '$1')
    .replace(/(?<![A-Za-z0-9_])\\{1,2}([^\\\n<>]{1,48}?)\\{1,2}(?![A-Za-z0-9_])/g, (full, inner: string) => {
      const t = inner.trim();
      if (!t || /^[([]/.test(t)) return full;
      const mathSignal = /[0-9=<>+\/*^_δΔλΣσΓ⊆⊂∈αβγθμπ≈≤≥≠∞→×·±√∅∀∃()]/.test(t);
      if (!mathSignal && !/^[A-Za-z]{1,3}$/.test(t)) return full;
      if (/^[A-Za-z]{4,}$/.test(t)) return full;
      if (t.split(/\s+/).some((w) => /^[a-zà-ÿ]{4,}$/.test(w))) return full;
      return t;
    })
    .replace(/(?<!\\\()\\([A-Za-z](?:_\{?\w+\}?)?)\\(?!\))/g, '$1')
    // Comandos LaTeX conhecidos com barra dos dois lados (\right\, \left\,
    // \cdot\): left/right somem (só dimensionam), os demais viram símbolo.
    .replace(/\\(left|right|big|Big|bigg|Bigg)\\?/g, '')
    .replace(/\\(cdot|times|div|pm|mp|leq|geq|neq|approx|infty|to|rightarrow|leftarrow|in|subseteq|subset|alpha|beta|gamma|delta|theta|lambda|mu|pi|sigma|phi|omega|Delta|Sigma|Gamma|Omega)\\(?!\))/g,
      (_m, name: string) => ({ cdot:'·',times:'×',div:'÷',pm:'±',mp:'∓',leq:'≤',geq:'≥',neq:'≠',approx:'≈',infty:'∞',to:'→',rightarrow:'→',leftarrow:'←',in:'∈',subseteq:'⊆',subset:'⊂',alpha:'α',beta:'β',gamma:'γ',delta:'δ',theta:'θ',lambda:'λ',mu:'μ',pi:'π',sigma:'σ',phi:'φ',omega:'ω',Delta:'Δ',Sigma:'Σ',Gamma:'Γ',Omega:'Ω' } as Record<string,string>)[name] || name)
    .replace(/(?<!\\\()\\([A-Za-z]\w*)\\(?!\))/g, '$1');
  return cleaned.replace(/\u0005(\d+)\u0006/g,
    (_m, i: string) => mathChunks[Number(i)] ?? '');
}

/**
 * Asterisco solto de metadado/checklist salvo quebrado: 'Disciplina:* Redes',
 * 'Tema:*', 'Carrier Sense * Multiple Access *', marcador '* item' colado
 * em span. Multiplicação entre números (2 * 3) e negrito/itálico válidos
 * não são tocados.
 */
/**
 * Negrito partido por tags inline (ENEM/Grafos/Redes/Aspectos):
 * `**<span>Vértices</span>**`, `<strong>**Vértices**</strong>`,
 * `<span>**Disciplina:**</span>`, `**<span>Comutação</span> de pacotes**`,
 * `*<span>*Vértices*</span>*`. O parser markdown não casa ** com tag no
 * meio e a limpeza de órfãos comia só um lado, deixando ** cru na tela.
 * Normaliza para negrito comum antes de qualquer outra
 * regra. Só tags inline; bloco (p/div/li/br) nunca é atravessado.
 */
function normalizeSplitBold(value: string): string {
  const stripInlineTags = (inner: string) =>
    inner.replace(/<\/?(?:span|strong|em|b|i|u|small|mark)\b[^>]*>/gi, '');
  return value
    // *<span>*texto*</span>* e *<em>*</em>texto<em>*</em>*
    .replace(/\*<(?:span|em|i)\b[^>]*>\*([^*<>]{1,200}?)\*<\/(?:span|em|i)>\*/gi, '**$1**')
    .replace(/\*<(?:span|em|i)\b[^>]*>\*<\/(?:span|em|i)>([^*<>]{1,200}?)<(?:span|em|i)\b[^>]*>\*<\/(?:span|em|i)>\*/gi, '**$1**')
    // <strong>**texto**</strong> / <span>**texto:**</span>
    .replace(/<(?:strong|b|span|em|i)\b[^>]*>\s*\*\*([^*]{1,300}?)\*\*\s*<\/(?:strong|b|span|em|i)>/gi,
      (_m, inner: string) => `<strong>${stripInlineTags(inner).trim()}</strong>`)
    // **<span>texto</span> resto** — tags inline dentro do par viram texto
    .replace(/\*\*([^*]{1,300}?)\*\*/g, (full, inner: string) => {
      if (!/<(?:span|strong|em|b|i|u|small|mark)\b/i.test(inner)) return full;
      if (/<(?:p|div|li|ul|ol|h[1-6]|br|table|tr|td)\b/i.test(inner)) return full;
      const text = stripInlineTags(inner).replace(/\s+/g, ' ').trim();
      return text ? `**${text}**` : full;
    })
    // Par atravessando linhas/tags de bloco: '**endereços MAC\n...**' ou
    // fechamento em outra linha/tag. Vira <strong> limpo (sem ** cru).
    .replace(/\*\*([^*]{1,400}?)\*\*/gs, (full, inner: string) => {
      if (!/[\n<]/.test(inner)) return full;
      const text = inner.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      return text ? `<strong>${text}</strong>` : full;
    });
}

function cleanStrayAsterisks(value: string): string {
  value = normalizeSplitBold(value);
  // ** órfão em qualquer posição ('e **endereços MAC.', 'significa
  // **Application-Specific Integrated Circuit.'): protege pares válidos
  // **texto** (curtos, sem fechar frase) e código/potência, remove o resto.
  // Contar por linha falhava: HTML salvo numa linha só fazia o órfão
  // casar par com o negrito seguinte e sobrar ** cru na tela.
  const protectedChunks: string[] = [];
  const protect = (chunk: string) => `\u0001${protectedChunks.push(chunk) - 1}\u0002`;
  value = value
    .replace(/```[\s\S]*?```|~~~[\s\S]*?~~~/g, protect)
    .replace(/`[^`\n]+`/g, protect)
    .replace(/\d\s*\*\*\s*\d/g, protect)
    .replace(/\*\*([^\n*]{1,90}?)\*\*/g, (full, inner: string) =>
      (/[.!?]$/.test(inner.trim()) || /[.!?]\s/.test(inner)) ? full : protect(full))
    .replace(/\*\*/g, '')
    .replace(/\u0001(\d+)\u0002/g, (_m, i: string) => protectedChunks[Number(i)] ?? '');
  return normalizeExoticChars(value)
    // ** partido por tags: *<span>*</span>, <span>*</span><span>*</span>
    .replace(/\*(?:\s*<\/?(?:span|strong|em|b|i)\b[^>]*>\s*)+\*/g, '**')
    .replace(/<(?:span|strong|em|b|i)\b[^>]*>\s*\*\*\s*<\/(?:span|strong|em|b|i)>/g, '')
    // ** órfão em qualquer posição: colado em espaço/pontuação/tag ou sem par
    // na mesma linha. Negrito válido **texto** (sem espaço nas pontas) fica.
    .replace(/\*\*(?=[.,;:!?)]|<)/g, '')
    // * solto entre tags ou colado em tag
    // Metadado com rótulo em tag: <strong>Disciplina:</strong>* Redes
    .replace(/(<\/(?:strong|b|em|span)>)\*(?=\s)/g, '$1')
    .replace(/(<\/(?:strong|b|em|span)>)\*(?=[A-Za-zÀ-ÿ])/g, '$1 ')
    // Asterisco dentro de tag inline: Vértices <em>*</em>, / N <span>*</span> representa
    .replace(/\s*<(?:em|span|strong|b|i)\b[^>]*>\s*\*\s*<\/(?:em|span|strong|b|i)>(?=[\s.,;:!?)]|$)/gm, '')
    // Parágrafo que é só o marcador: <p>*</p> antes do item do checklist
    .replace(/<p\b[^>]*>\s*(?:<[^>]+>\s*)*\*(?:\s*<[^>]+>)*\s*<\/p\s*>/gi, '')
    .replace(/:\*(?=\s)/g, ':')
    .replace(/:\*(?=[A-Za-zÀ-ÿ])/g, ': ')
    .replace(/(?<=[A-Za-zÀ-ÿ]) \* (?=[A-Za-zÀ-ÿ])/g, ' ')
    .replace(/(?<=[A-Za-zÀ-ÿ]) \*(?=[.,;:!?)\]]|$)/gm, '')
    .replace(/(^|>\s*)\*(<\/(?:span|strong|em|b|i)>)?\s+(?=[A-ZÀ-Ú])/gm, '$1$2')
    // Sistêmico (varredura 56): '*:' de glossário, '*' no fim de item/frase,
    // '**' órfão sem par e shortcode de importador [et_pb_section ...].
    .replace(/\*\s*:/g, ':')
    .replace(/\s\*+(?=\s*(?:<\/(?:p|li|div|span|strong|em)>|$))/gm, '')
    .replace(/\[\/?et_pb_[^\]]*\]/gi, '')
    .replace(/\[(?:\/)?(?:vc_|et_)[a-z_]+[^\]]*\]/gi, '');
}


/**
 * Limpeza no HTML FINAL renderizado (última barreira): qualquer ** que
 * tenha escapado das etapas anteriores — HTML salvo numa linha só, par
 * partido por tags, caminho que não passou pela normalização — sai da
 * tela. Código (<code>/<pre>) e potência entre números ficam intactos.
 */
function cleanFinalHtml(html: string): string {
  const protectedChunks: string[] = [];
  const protect = (chunk: string) => `\u0001${protectedChunks.push(chunk) - 1}\u0002`;
  return html
    .replace(/<(code|pre)\b[^>]*>[\s\S]*?<\/\1>/gi, protect)
    .replace(/\d\s*\*\*\s*\d/g, protect)
    .replace(/\*\*/g, '')
    .replace(/\u0001(\d+)\u0002/g, (_m, i: string) => protectedChunks[Number(i)] ?? '');
}

/**
 * Corte do recomeço NP1/NP2 no texto bruto (antes de parsear blocos):
 * depois de um "Resumo Final", se a apostila recomeça ("APOSTILA NP1 —
 * ..."), o trecho repetido sai da exibição. Preserva um eventual
 * Glossário/Resumo de estudo que venha depois do trecho repetido.
 * Funciona com HTML numa linha só e com markdown, sem apagar dado.
 */
function cutRepeatedNpRestart(raw: string): string {
  const resumo = raw.search(/resumo\s+final/i);
  if (resumo < 0) return raw;
  const tail = raw.slice(resumo);
  const restart = tail.search(/apostila\s+np[12]\b/i);
  if (restart < 0) return raw;
  const cutStart = resumo + restart;
  // Recua até o início do título/bloco do recomeço (tag ou quebra anterior).
  const before = raw.slice(0, cutStart);
  const blockStart = Math.max(before.lastIndexOf('<h'), before.lastIndexOf('\n#'), before.lastIndexOf('<p'));
  const start = blockStart > resumo ? blockStart : cutStart;
  const after = raw.slice(cutStart);
  const keep = after.search(/(gloss[aá]rio|resumo\s+de\s+estudo|refer[êe]ncias)/i);
  if (keep > 0) {
    const keepBlock = Math.max(after.lastIndexOf('<h', keep), after.lastIndexOf('\n#', keep), after.lastIndexOf('<p', keep));
    return raw.slice(0, start) + '\n' + after.slice(keepBlock > 0 ? keepBlock : keep);
  }
  return raw.slice(0, start);
}

function renderInline(input: string): { __html: string } {
  if (!input) return { __html: '' };

  // Auditoria de formatação 23/12/2026 — perdas silenciosas corrigidas:
  // autolink <https://…>/<email> vira link (antes o sanitize comia);
  // '<' que não abre tag conhecida é texto (x<y e y>z não some o meio);
  // caminho Windows C:\Users\… não perde as barras para o limpador de chips;
  // LaTeX solto \frac{a}{b}/\textbf{x}/\emph{x} vira texto formatado.
  const protectedPaths: string[] = [];
  input = input
    .replace(/\b[A-Za-z]:\\[^\s<>"']+/g, (m) => {
      protectedPaths.push(m);
      return `__DECODE_PATH_${protectedPaths.length - 1}__`;
    })
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '$1/$2')
    .replace(/\\textbf\{([^{}]+)\}/g, '**$1**')
    .replace(/\\(?:emph|textit)\{([^{}]+)\}/g, '*$1*')
    .replace(/\\sqrt\{([^{}]+)\}/g, '√$1');

  // Alguns conteúdos antigos foram salvos com tags/entidades literais, por exemplo
  // `&lt;u&gt;Título&lt;/u&gt;`. Decodificamos antes do markdown e sanitizamos no final.
  input = removeEditorialPlaceholders(fixKnownAccents(cleanStrayAsterisks(cleanLegacyChips(normalizePlainMathExpressions(normalizeRichContent(input))
    // Importadores às vezes duplicam a barra: \\(x\\) deve virar \\(x\\)
    .replace(/\\\\([()\[\]])/g, '\\$1')))))
    // Aspas e cifrões escapados vazando do importador: \"S0\" -> "S0", \$x\$ -> $x$
    .replace(/\\"/g, '"')
    .replace(/\\\$/g, '$')
    // Math colado em tag inline (de<span>$x$</span>recebe) ganha os espaços
    // que o HTML salvo perdeu, senão a frase cola em volta da fórmula.
    .replace(/([A-Za-zÀ-ÿ])(<(?:span|em|strong|code|i|b)\b[^>]*>)(\$|\\\()/g, '$1 $2$3')
    .replace(/(\$|\\\))(<\/(?:span|em|strong|code|i|b)>)([A-Za-zÀ-ÿ])/g, '$1$2 $3')
    // Depois da decodificação de entidades: autolink vira link e '<' que
    // não abre tag conhecida é texto (x<y e y>z não perde o meio).
    .replace(/<(https?:\/\/[^\s<>]+)>/g, '[$1]($1)')
    .replace(/<([\w.+-]+@[\w-]+\.[\w.-]+)>/g, '[$1](mailto:$1)')
    .replace(/<(?=\/?[A-Za-z])\/?([A-Za-z][A-Za-z0-9-]*)/g, (full, tag: string) =>
      /^(?:u|mark|sub|sup|span|div|strong|em|b|i|s|small|br|a|p|table|thead|tbody|tr|th|td|ul|ol|li|h[1-6]|code|pre|blockquote|img|hr|math|mi|mo|mn|msup|msub|msubsup|mfrac|msqrt|mroot|mrow|mtext|mspace|semantics|details|summary)$/i.test(tag)
        ? full
        : full.replace('<', '&lt;'));

  // Code span / <code> que contém SÓ math (`\(S_0\)`, `\S0\`, <code>$x$</code>)
  // não é código: tira o chip e deixa a extração de math renderizar a fórmula.
  const mathOnlyInner = (inner: string) => {
    const t = inner.trim();
    return /^\\{1,2}\([\s\S]+\\{1,2}\)$/.test(t)
      || /^\$[^$]+\$$/.test(t)
      || /^\\?[A-Za-z]\w*\\?$/.test(t) && /[\\_\d]/.test(t)
      || /^[A-Za-z](?:_\{?\w+\}?|\d+)?$/.test(t)
      || /^\\?[δΔλΣσΓ⊆⊂∈αβγθμπ≈≤≥≠∞→×·±√∅∀∃]\\?$/.test(t)
      || /^[A-Za-z]\s*=\s*\S{1,30}$/.test(t)
      || /^[A-Za-z]\w*\/[A-Za-z0-9]\w*$/.test(t);
  };
  // Chip pode trazer a pontuação da frase dentro dele (<code>\S0\.</code>,
  // `\A\,`, <code> \(S_1\). </code>, <code><span>\Y\</span>;</code>):
  // separa núcleo math + pontuação e preserva a pontuação fora do chip.
  const chipMath = (inner: string): string | null => {
    const plain = inner.replace(/<[^>]+>/g, '').trim();
    const punctMatch = plain.match(/^(.*?)\s*([.,;:!?]+)$/s);
    const core = punctMatch ? punctMatch[1].trim() : plain;
    const punct = punctMatch ? punctMatch[2] : '';
    return core && mathOnlyInner(core) ? `${core}${punct}` : null;
  };
  input = input
    .replace(/<code\b[^>]*>([\s\S]*?)<\/code\s*>/gi, (full, inner: string) => chipMath(inner) ?? full)
    .replace(/`([^`\n]+)`/g, (full, inner: string) => chipMath(inner) ?? full);

  // Se o input já parece ser HTML sanitizado (com tags span/div/style injetadas pelo editor)
  // precisamos tomar cuidado para não escapar as tags HTML válidas que o editor usa
  // TipTap gera HTML como <span style="font-family: ...; font-size: ...; color: ...">texto</span>
  
  input = input.replace(/^\s*\[ \]\s*/,'☐ ').replace(/^\s*\[[xX]\]\s*/,'☑ ');
  // 0. Extrai fórmulas matemáticas ANTES de qualquer escape
  const mathPlaceholders: string[] = [];
  let safe = input
    .replace(/\$\$([\s\S]+?)\$\$/g, (full, tex) => {
      // $$ solto de checklist pareando com o próximo $$ engole itens inteiros
      // como "fórmula" de prosa. Par implausível: tira os delimitadores e
      // mantém o texto (os itens voltam a aparecer).
      if (!isPlausibleMathTex(String(tex))) return String(tex);
      mathPlaceholders.push(renderMathToHTML(normalizeTex(String(tex)), true));
      return `${MATH_TOKEN_PREFIX}${mathPlaceholders.length - 1}__`;
    })
    // $$ restante é solto (sem par): não vaza cru na tela.
    .replace(/\$\$/g, '')
    .replace(/\\{1,2}\[([\s\S]+?)\\{1,2}\]/g, (_m, tex) => {
      mathPlaceholders.push(renderMathToHTML(normalizeTex(String(tex)), true));
      return `${MATH_TOKEN_PREFIX}${mathPlaceholders.length - 1}__`;
    })
    .replace(/\\{1,2}\(([\s\S]+?)\\{1,2}\)/g, (_m, tex) => {
      mathPlaceholders.push(renderMathToHTML(normalizeTex(String(tex)), false));
      return `${MATH_TOKEN_PREFIX}${mathPlaceholders.length - 1}__`;
    })
    .replace(/(^|[^\\$])\$([^$]{1,300}?)\$(?!\d)/g, (full, pre, tex) => {
      const t = String(tex).trim();
      if (!t) return full;
      const looksMath =
        /[\\^_={}]|\\frac|\\sqrt|\\sum|\\int|\\pi|\\alpha|\\beta|\\theta|\\cdot|\\times|\\div|\\le|\\ge|\\ne|\\to|\\infty/.test(t)
        || /^[a-zA-Z\d]{1,4}$/.test(t)
        || /^[A-Za-z]{1,3}[0-9]?\s*[=+\-*/<>]\s*\S+$/.test(t)
        || /^[a-zA-Z\d][\^_]/.test(t)
        || /^O\(.+\)$/.test(t)
        || /[><=]=?/.test(t)
        || /\d+[a-zA-Z]/.test(t)
        || /^[a-zA-Z]\(.*\)$/.test(t)
        || /[δ∈Σ≈≤≥≠αβγθλμπ∞→←±×÷√]/.test(t)
        || /^[a-zA-Z]\s*[=+\-*/<>]/.test(t);
      if (!looksMath) return full;
      mathPlaceholders.push(renderMathToHTML(normalizeTex(t), false));
      return `${pre}${MATH_TOKEN_PREFIX}${mathPlaceholders.length - 1}__`;
    });

  // Comandos LaTeX soltos, sem delimitadores (\in, \subseteq, \delta...):
  // viram o símbolo em vez de vazar crus ou sumir.
  safe = safe.replace(/\\{1,2}(delta|Delta|alpha|beta|gamma|theta|lambda|mu|pi|sigma|Sigma|in|subseteq|subset|supseteq|approx|leq|geq|neq|infty|to|times|cdot|div|pm|sqrt|log|ln|emptyset|forall|exists|land|lor|neg|oplus|otimes|cap|cup|mid|parallel|perp|angle|degree)\b/g,
    (_m, name: string) => ({ ...LATEX_SYMBOL_NAMES, subseteq: '⊆', subset: '⊂', supseteq: '⊇', log: 'log', ln: 'ln', emptyset: '∅', forall: '∀', exists: '∃', land: '∧', lor: '∨', neg: '¬', oplus: '⊕', otimes: '⊗', cap: '∩', cup: '∪', mid: '∣', parallel: '∥', perp: '⊥', angle: '∠', degree: '°' } as Record<string, string>)[name] || name);

  // Expoentes e índices escritos em texto puro, fora de delimitadores LaTeX.
  safe = safe
    .replace(/([A-Za-z0-9)\]])(?:\^\{([^{}]{1,24})\}|\^(-?\d+|[A-Za-z]))/g,
      (_m, base: string, braced?: string, plain?: string) => `${base}<sup>${braced || plain}</sup>`)
    .replace(/([A-Za-z])(?:_\{([^{}]{1,24})\}|_(\d+|[A-Za-z]))(?![A-Za-z0-9_])/g,
      (_m, base: string, braced?: string, plain?: string) => `${base}<sub>${braced || plain}</sub>`);

  // 1. Markdown inline → HTML
  safe = safe
    .replace(/!\[([^\]]*)\]\(\s*([^)\s]+)(?:\s+"[^"]*")?\s*\)/g, (_m, alt: string, src: string) =>
      `<img src="${safeUrl(src).replace(/"/g, '&quot;')}" alt="${String(alt).replace(/"/g, '&quot;')}" loading="lazy" style="max-width:100%;height:auto;border-radius:10px" />`)
    .replace(/\[([^\]]+)\]\(\s*((?:[^()\s]+|\([^()]*\))+)(?:\s+"[^"]*")?\s*\)/g, (_m, text: string, href: string) =>
      `<a href="${safeUrl(href).replace(/"/g, '&quot;')}" target="_blank" rel="noopener noreferrer" class="text-primary underline">${text}</a>`)
    .replace(/\[([^\]]+)\]\(\s*\)/g, '$1')
    .replace(/\*{3}([^*\n]+)\*{3}/g, '<strong><em>$1</em></strong>')
    .replace(/\*{2}([^*\n]+?)\*{2}(\*)?/g, (_m, inner: string, extra?: string) =>
      `<strong>${inner}${extra || ''}</strong>`)
    .replace(/(?<![\w_])__([^_\n]+)__(?![\w_])/g, '<strong>$1</strong>')
    .replace(/(?<![\w_])_([^_\n]+)_(?![\w_])/g, '<em>$1</em>')
    .replace(/(?<![*\w])\*(?!\s)([^*\n]+?)\*(?!\w)/g, '<em>$1</em>')
    .replace(/~~([^~\n]+)~~/g, '<s>$1</s>')
    .replace(/==([^=\n]+)==/g, '<mark>$1</mark>')
    .replace(/`([^`\n]+)`/g, '<code class="px-1 py-0.5 rounded-md bg-muted text-primary text-[0.92em] font-mono border border-border/20 shadow-sm">$1</code>')
    .replace(/^\s*#{1,6}\s+/gm, '');

  // URL solta no texto vira link clicável (fora de tag/atributo).
  safe = safe.split(/(<[^>]+>)/g).map((part) =>
    part.startsWith('<')
      ? part
      : part.replace(/(?<![\w/"'=])((?:https?:\/\/|www\.)[^\s<>"']*[\w\/#-])/g, (url: string) =>
          `<a href="${safeUrl(url.startsWith('www.') ? `https://${url}` : url).replace(/"/g, '&quot;')}" target="_blank" rel="noopener noreferrer" class="text-primary underline">${url}</a>`),
  ).join('');

  // 2. Sanitização final do HTML gerado (markdown + tags HTML cruas no input)
  safe = sanitizeHtml(safe)
    .replace(/style="([^"]*)"/gi, (_m, style: string) => {
      const kept = style
        .split(';')
        .map((d) => d.trim())
        // height/width em `em` são os struts do KaTeX salvo como HTML;
        // removê-los colapsa a fórmula até ela "sumir" da tela.
        .filter((d) => d && !/^(font-size|line-height|font-family|max-width|min-width)\s*:/i.test(d)
          && !/^(width|height)\s*:(?![^;]*em\s*$)/i.test(d));
      return kept.length ? `style="${kept.join('; ')}"` : '';
    });

  safe = cleanFinalHtml(safe);

  // 3. Restaura blocos KaTeX (HTML pronto) por último — sem escape/purify (confiável)
  safe = safe.replace(/([A-Za-zÀ-ÿ])__DECODE_MATH_(\d+)__/g, '$1 __DECODE_MATH_$2__')
    .replace(/__DECODE_MATH_(\d+)__([A-Za-zÀ-ÿ])/g, '__DECODE_MATH_$1__ $2')
    .replace(/__DECODE_MATH_(\d+)__/g, (_m, i) => mathPlaceholders[Number(i)] || '');

  safe = safe.replace(/__DECODE_PATH_(\d+)__/g, (_m, i) => protectedPaths[Number(i)] || '');

  return { __html: safe };
}

type ListItem = { content: string; children?: ListData[] };
type ListData = { items: ListItem[]; ordered: boolean; start?: number };

type Block =
  | { type: 'paragraph'; content: string }
  | { type: 'heading'; level: number; content: string }
  | ({ type: 'list' } & ListData)
  | { type: 'quote'; content: string }
  | { type: 'callout'; kind: 'info' | 'tip' | 'warning'; title: string; content: string }
  | { type: 'table'; header: string[]; rows: string[][] }
  | { type: 'html-table'; html: string }
  | { type: 'code'; lang: string; code: string }
  | { type: 'diagram'; code: string }
  | {
      type: 'image';
      alt: string;
      url: string;
      width?: string | null;
      align?: 'left' | 'center' | 'right';
      float?: 'none' | 'left' | 'right';
      marginX?: number;
      marginY?: number;
    }
  | { type: 'audio'; label: string; url: string; quizId?: string }
  | { type: 'audio-quiz'; aulaId: string; quizId: string }
  | { type: 'divider' }
  | { type: 'embed'; url: string };

const AUDIO_RE = /\.(mp3|wav|ogg|m4a|aac|webm)(\?.*)?$/i;

const AUDIO_PLAYER_TAG_RE = /<audio-player\b([^>]*)\/?\s*>/i;

type ParsedAudioPlayer = { label: string; url: string };

function readTagAttribute(attrs: string, name: string): string {
  const wanted = name.trim().toLowerCase();
  if (!wanted || wanted.length > 64) return '';
  const attributeRe = /([A-Za-z0-9_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
  let match: RegExpExecArray | null;
  while ((match = attributeRe.exec(attrs)) !== null) {
    if (match[1].toLowerCase() === wanted) return (match[2] ?? match[3] ?? '').trim();
  }
  return '';
}

function parseAudioPlayerTag(input: string): ParsedAudioPlayer | null {
  const match = input.match(AUDIO_PLAYER_TAG_RE);
  if (!match) return null;
  const url = readTagAttribute(match[1], 'src');
  if (!url || !/^https?:\/\//i.test(url)) return null;
  return {
    url,
    label: readTagAttribute(match[1], 'title') || 'Áudio da Aula',
  };
}

function splitEmbeddedAudioPlayer(input: string): { before: string; after: string; audio: ParsedAudioPlayer } | null {
  const match = input.match(AUDIO_PLAYER_TAG_RE);
  if (!match) return null;
  const audio = parseAudioPlayerTag(match[0]);
  if (!audio) return null;
  const after = input.slice((match.index ?? 0) + match[0].length).trim();
  return {
    before: input.slice(0, match.index).trim(),
    after: after.replace(/^(\d+)(?=[A-Za-zÀ-ÖØ-öø-ÿ])/, '$1 '),
    audio,
  };
}

function calloutKind(label: string): { kind: 'info' | 'tip' | 'warning'; title: string } {
  const l = label.toLowerCase();
  if (/(dica|tip)/.test(l)) return { kind: 'tip', title: 'Dica' };
  if (/(atenção|atencao|cuidado|alerta|warning)/.test(l)) return { kind: 'warning', title: 'Atenção' };
  if (/(importante|nota|observa)/.test(l)) return { kind: 'info', title: label };
  return { kind: 'info', title: label };
}

/* ============================================================
 * Detecção de blocos de código SEM cercas markdown.
 * Muitos materiais (ex.: APS) trazem snippets de C#/Unity, Python,
 * JS, SQL etc. apenas como texto. Aqui inferimos o início/fim
 * desses blocos por heurística e os envolvemos em ``` para que
 * o parser principal trate como bloco de código copiável.
 * ============================================================ */

const FILENAME_HEADER_RE = /^\s*(?:\d+[.)]\s*)?([A-Za-z_][\w-]*)\.(cs|js|jsx|ts|tsx|py|java|cpp|c|h|hpp|html?|css|scss|sql|php|rb|go|rs|kt|swift|sh|bash|json|xml|yaml|yml)\b/i;

const EXT_TO_LANG: Record<string, string> = {
  cs: 'csharp', js: 'javascript', jsx: 'jsx', ts: 'typescript', tsx: 'tsx',
  py: 'python', java: 'java', cpp: 'cpp', c: 'c', h: 'c', hpp: 'cpp',
  html: 'html', htm: 'html', css: 'css', scss: 'scss', sql: 'sql',
  php: 'php', rb: 'ruby', go: 'go', rs: 'rust', kt: 'kotlin',
  swift: 'swift', sh: 'bash', bash: 'bash', json: 'json', xml: 'xml',
  yaml: 'yaml', yml: 'yaml',
};

const CODE_START_RE = /^\s*(using\s+[\w.]+\s*;|import\s+[\w{}\s,*]+\s+from\s+['"]|import\s+[\w.]+\s*;?$|from\s+[\w.]+\s+import\s+|#include\s*[<"]|namespace\s+[\w.]+|public\s+(?:static\s+)?(?:partial\s+)?(?:class|interface|enum|struct|void|int|string|bool|float|double|override|virtual|async|IEnumerator)\b|private\s+(?:static\s+)?(?:class|void|int|string|bool|float|double|readonly)\b|protected\s+(?:class|void|int|string|override)\b|internal\s+(?:class|void|sealed)\b|class\s+[A-Z]\w*\s*[:({]?|interface\s+I?[A-Z]\w*|function\s+\w+\s*\(|def\s+\w+\s*\(|const\s+\w+\s*=\s*(?:\(|function|async)|let\s+\w+\s*=|var\s+\w+\s*=|<\?php|<!DOCTYPE|<html\b|SELECT\s+.+\s+FROM\s+|CREATE\s+TABLE\s+|if\s*\([^)]+\)\s*\{?\s*$|for\s*\(.+;.+;.+\)|while\s*\([^)]+\)|switch\s*\([^)]+\)|[\w.]+\s*=\s*new\s+[A-Z]\w*\s*\(|@[A-Z]\w+\b|\[Serializable\]|\[SerializeField\]|\[RequireComponent\b|void\s+(?:Start|Update|Awake|OnEnable|OnDisable|FixedUpdate|LateUpdate|OnCollisionEnter|OnTriggerEnter)\s*\(\s*\)|Debug\.(?:Log|LogError|LogWarning)\s*\(|(?:Vector[234]|Quaternion|Transform|GameObject|Rigidbody|Color)\s+\w+\s*=|gameObject\.\w+|transform\.\w+|StartCoroutine\s*\(|return\s+new\s+[A-Z]\w*\s*\()/i;

const CODE_LINE_RE = /^(\s{2,}|\t)|[{};]\s*$|=>|^\s*(?:\/\/|\/\*|\*\s|#\s|--\s)|^\s*[\w.]+\s*\([^)]*\)\s*;?\s*$/;

/** Detecta a linguagem a partir das primeiras linhas. */
function guessLang(code: string): string {
  const head = code.slice(0, 400);
  if (/using\s+UnityEngine|MonoBehaviour|public\s+class\s+\w+\s*:/.test(head)) return 'csharp';
  if (/^\s*using\s+[A-Z]\w*(\.[A-Z]\w*)*\s*;/.test(head)) return 'csharp';
  if (/^\s*#include\s*</.test(head)) return 'cpp';
  if (/^\s*(?:from\s+\w+\s+import|def\s+\w+|import\s+\w+\s*$)/m.test(head)) return 'python';
  if (/^\s*(?:import\s+.+from\s+['"]|export\s+(?:default\s+)?(?:function|const|class))/m.test(head)) return 'typescript';
  if (/^\s*(?:function\s+\w+|const\s+\w+\s*=|let\s+\w+\s*=)/m.test(head)) return 'javascript';
  if (/^\s*<\?php/.test(head)) return 'php';
  if (/^\s*<!DOCTYPE|^\s*<html\b/i.test(head)) return 'html';
  if (/^\s*SELECT\s+.+\s+FROM\s+/i.test(head)) return 'sql';
  if (/public\s+(?:static\s+)?void\s+main\s*\(\s*String/.test(head)) return 'java';
  return 'text';
}

/** Pré-processa o markdown injetando ``` em blocos de código sem cercas. */
function wrapInferredCodeBlocks(raw: string): string {
  if (!raw) return raw;
  if (raw.includes('```') || raw.includes('~~~')) {
    // Divide pelos blocos cercados; processa apenas as partes fora das cercas.
    // Dividimos linha-a-linha para tolerar cercas mal formadas (ímpares).
    const linesAll = raw.split('\n');
    const out: string[] = [];
    let buffer: string[] = [];
    let inFence = false;
    const flush = () => {
      if (!buffer.length) return;
      const text = buffer.join('\n');
      // Sem chamada recursiva: processamos diretamente o segmento sem cercas
      out.push(processUnfenced(text));
      buffer = [];
    };
    for (const l of linesAll) {
      if (/^(```|~~~)/.test(l.trim())) {
        if (inFence) {
          out.push(l);
          inFence = false;
        } else {
          flush();
          out.push(l);
          inFence = true;
        }
        continue;
      }
      if (inFence) out.push(l);
      else buffer.push(l);
    }
    if (inFence) {
      // Cerca não fechada — fecha automaticamente para preservar o restante
      out.push('```');
    }
    flush();
    return out.join('\n');
  }
  return processUnfenced(raw);
}

/** Núcleo da heurística para detectar e cercar blocos de código sem fences. */
function processUnfenced(raw: string): string {

  const lines = raw.split('\n');
  const out: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const prevI = i;
    const line = lines[i];

    // Cabeçalho tipo "1. GameManager.cs" ou "GameManager.cs"
    const fileMatch = line.match(FILENAME_HEADER_RE);
    let forcedLang: string | null = null;
    if (fileMatch) {
      forcedLang = EXT_TO_LANG[fileMatch[2].toLowerCase()] || 'text';
    }

    const looksLikeCodeStart = CODE_START_RE.test(line);
    if (!looksLikeCodeStart && !(fileMatch && i + 1 < lines.length)) {
      out.push(line);
      i++;
      continue;
    }

    // Se foi um cabeçalho de arquivo, mantém o cabeçalho como parágrafo
    // e procura o início real do código nas próximas ~3 linhas.
    let startIdx = i;
    if (fileMatch && !looksLikeCodeStart) {
      out.push(line);
      i++;
      // pula linhas vazias ou descritivas curtas
      let probed = 0;
      while (i < lines.length && probed < 4) {
        const l = lines[i];
        if (CODE_START_RE.test(l)) { startIdx = i; break; }
        if (!l.trim()) { out.push(l); i++; probed++; continue; }
        // descrição curta antes do código
        if (l.trim().length < 80 && !/[.;{}]$/.test(l.trim())) {
          out.push(l); i++; probed++; continue;
        }
        break;
      }
      if (i >= lines.length || !CODE_START_RE.test(lines[i])) {
        continue; // não achou código de fato
      }
    }

    // Coleta linhas do bloco de código
    const codeLines: string[] = [];
    let blankRun = 0;
    let j = startIdx;
    while (j < lines.length) {
      const l = lines[j];
      const trimmed = l.trim();

      if (!trimmed) {
        blankRun++;
        if (blankRun >= 2) break; // duas linhas em branco encerram o bloco
        codeLines.push(l);
        j++;
        continue;
      }
      blankRun = 0;

      // Se a linha parece prosa (sentença com pontuação final, sem sinais de código)
      const looksLikeProse =
        /[.!?]$/.test(trimmed) &&
        !/[;{}=()<>]/.test(trimmed) &&
        !CODE_LINE_RE.test(l) &&
        trimmed.split(' ').length > 5;
      // Cabeçalho de novo arquivo encerra o bloco atual
      const isNewFileHeader = FILENAME_HEADER_RE.test(l) && j !== startIdx;

      if (looksLikeProse || isNewFileHeader) break;

      codeLines.push(l);
      j++;
    }

    // Remove linhas em branco no final
    while (codeLines.length && !codeLines[codeLines.length - 1].trim()) codeLines.pop();

    const hasStrongCodeSignals = codeLines.some((l) => /[{};]|=>|\(\s*\)\s*$/.test(l));
    if (codeLines.length >= 2 || (codeLines.length >= 1 && hasStrongCodeSignals)) {
      const code = codeLines.join('\n');
      const lang = forcedLang || guessLang(code);
      out.push('```' + lang);
      out.push(code);
      out.push('```');
      i = j;
    } else {
      out.push(line);
      i++;
    }

    // Garantia: nunca permitir que `i` fique parado (proteção contra loop infinito)
    if (i <= prevI) i = prevI + 1;
  }

  return out.join('\n');
}

function normalizeHtmlTableMarkup(fragment: string): string {
  // Célula de tabela HTML não passa pelo renderInline: chip legado
  // (\Y = λ(S,X)\, \A/P\) e asterisco solto limpam aqui também.
  fragment = cleanStrayAsterisks(cleanLegacyChips(fragment));
  // Separadora markdown salva dentro da tabela HTML (<tr> de traços/pipes)
  // não é linha de dados: descarta em qualquer posição.
  const withoutSepRows = fragment.replace(/<tr\b[^>]*>[\s\S]*?<\/tr\s*>/gi, (row) => {
    const plain = row.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').trim();
    return /^[|\s:.-]+$/.test(plain) && plain.includes('-') ? '' : row;
  });
  const trimmed = withoutSepRows.trim();
  if (/^<table\b/i.test(trimmed)) return trimmed;
  if (/^<(?:thead|tbody)\b/i.test(trimmed)) return `<table>${trimmed}</table>`;
  if (/^<tr\b/i.test(trimmed)) return `<table><tbody>${trimmed}</tbody></table>`;
  if (/^<(?:th|td)\b/i.test(trimmed)) return `<table><tbody><tr>${trimmed}</tr></tbody></table>`;
  return `<table><tbody><tr>${trimmed}</tr></tbody></table>`;
}

function countHtmlTableCells(markup: string): number {
  return (markup.match(/<(?:td|th)\b/gi) || []).length;
}

function hasHtmlTableMarkup(markup: string): boolean {
  return /<(?:table|thead|tbody|tr|th|td)\b/i.test(markup);
}

function extractHtmlTableFragments(text: string, token: (index: number) => string, htmlTables: string[]): string {
  const capture = (markup: string) => `\n${token(htmlTables.push(markup) - 1)}\n`;

  // Alguns importadores preservam apenas um trecho de tabela. Extraímos do
  // maior para o menor para evitar que <td>/<tr> internos sejam processados
  // duas vezes. Cada fragmento será envolvido por normalizeHtmlTableMarkup.
  return text
    .replace(/<table\b[\s\S]*?<\/table\s*>/gi, capture)
    .replace(/<(thead|tbody)\b[\s\S]*?<\/\1\s*>/gi, capture)
    .replace(/<tr\b[\s\S]*?<\/tr\s*>(?:\s*<tr\b[\s\S]*?<\/tr\s*>)*/gi, capture)
    .replace(/<(td|th)\b[\s\S]*?<\/\1\s*>(?:\s*<(td|th)\b[\s\S]*?<\/\2\s*>)*/gi, capture);
}


const MATH_SYMBOL_TO_COMMAND: Record<string, string> = {
  'δ': '\\delta', 'Δ': '\\Delta', 'λ': '\\lambda', 'Σ': '\\Sigma', 'σ': '\\sigma',
  'Γ': '\\Gamma', '⊆': '\\subseteq', '⊂': '\\subset', '∈': '\\in', 'α': '\\alpha',
  'β': '\\beta', 'γ': '\\gamma', 'θ': '\\theta', 'μ': '\\mu', 'π': '\\pi',
  '≈': '\\approx', '≤': '\\leq', '≥': '\\geq', '≠': '\\neq', '∞': '\\infty',
  '→': '\\to', '×': '\\times', '·': '\\cdot', '±': '\\pm', '√': '\\sqrt',
};

/** Normaliza o TeX interno: barra duplicada e símbolo com barra viram comando. */
function normalizeTex(tex: string): string {
  return tex
    .replace(/\\(?:left|right)(?![A-Za-z])/g, '')
    .replace(/\\([δΔλΣσΓ⊆⊂∈αβγθμπ≈≤≥≠∞→×·±√])/g, (_m, sym: string) => MATH_SYMBOL_TO_COMMAND[sym] || sym)
    .replace(/\\\\([a-zA-Z]+)/g, '\\$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Causa raiz da 4ª rodada: delimitadores math em linhas separadas (com
 * linhas em branco entre eles) eram partidos em parágrafos distintos e os
 * comandos convertidos para símbolo mantendo a barra (\delta -> \δ).
 * Aqui os blocos math são extraídos ANTES de qualquer conversão, colapsados
 * numa linha só e devolvidos como $$...$$ / \(...\) para o renderInline
 * renderizar com KaTeX. Fora de cercas de código apenas.
 */
/**
 * $$ de checklist ("$$ O que é uma rede...") pareando com o próximo $$ fazia
 * itens inteiros sumirem como fórmula de prosa. Só é math de verdade se não
 * tiver tag HTML, marcador de lista nem prosa longa sem comando/símbolo.
 */
function isPlausibleMathTex(tex: string): boolean {
  const t = tex.trim();
  if (!t) return false;
  if (/<\/?[a-z][^>]*>/i.test(t)) return false;
  if (/\n\s*(?:[-*+•]|\d+[.)])\s+\S/.test(t)) return false;
  if (/\\begin\{/.test(t)) return true;
  const words = t.split(/\s+/).filter((w) => /[A-Za-zÀ-ÿ]{2,}/.test(w));
  const hasMathSignal = /\\[a-zA-Z]+|[\^_={}<>]|[δΔλΣσΓ⊆⊂∈αβγθμπ≈≤≥≠∞→×·±√∅∀∃]|\d|\s[+\-*/=<>]\s|^[A-Za-z]\s*\(/.test(t);
  // Prosa curta de checklist ("O que é uma rede") também não é fórmula.
  if (words.length >= 2 && !hasMathSignal) return false;
  if (t.includes('\n') && !hasMathSignal) return false;
  if (/\n\s*\n/.test(t) && words.length > 3 && !hasMathSignal) return false;
  return true;
}

/**
 * Diagrama ASCII/box-drawing (fita, estados): caixas ┌─┐/+---+, setas
 * ───>/----->/▼▲. É desenho monoespaçado, nunca código nem tabela.
 */
function isDiagramText(text: string): boolean {
  const lines = text.split('\n').map((l) => l.replace(/<[^>]+>/g, ''));
  const box = lines.filter((l) => /[│┌┐└┘├┤┬┴┼─═║╔╗╚╝]/.test(l)).length;
  const plusBox = lines.filter((l) => /\+[-=]{2,}\+/.test(l)).length;
  const arrows = lines.filter((l) => /[-─]{2,}>|[▼▲►◄]/.test(l)).length;
  // Diagrama de estados sem caixa: transições '(q0) --a--> (q1)' em linhas
  // seguidas são desenho monoespaçado, não código nem parágrafo.
  const transitions = lines.filter((l) => /--\S{0,4}-->|[-─]{2,}>/.test(l)).length;
  const stateTokens = (text.match(/\(\s*q\d+\s*\)|\bq\d+\b/g) || []).length;
  if (transitions >= 2 || (transitions >= 1 && stateTokens >= 2)) return true;
  if (/FITA|CABE[ÇC]A DE LEITURA/i.test(text) && (box || arrows)) return true;
  if (plusBox >= 2) return true;
  if (box >= 2) return true;
  if (box >= 1 && arrows >= 1) return true;
  if (plusBox >= 1 && arrows >= 1) return true;
  return false;
}

function normalizeMathBlocks(text: string): string {
  const collapse = (tex: string) => normalizeTex(tex);
  return text
    // \[ ... \] e \[ ... \] multilinha (inclusive linhas em branco dentro)
    .replace(/\\{1,2}\[([\s\S]+?)\\{1,2}\]/g, (_m, tex: string) => `\n\n$$${collapse(tex)}$$\n\n`)
    // $$ ... $$ multilinha — par implausível (checklist/prosa) perde só os $$.
    .replace(/\$\$([\s\S]+?)\$\$/g, (_m, tex: string) =>
      isPlausibleMathTex(tex) ? `\n\n$$${collapse(tex)}$$\n\n` : tex)
    // $$ solto no início de item/linha, sem par: some o delimitador, fica o item.
    .replace(/(^|\n|<li\b[^>]*>)(\s*(?:[-*+•]\s+)?)\$\$\s+(?=[A-ZÀ-Úa-zà-ú])/gm, '$1$2')
    // \( ... \) e \( ... \) multilinha
    .replace(/\\{1,2}\(([\s\S]+?)\\{1,2}\)/g, (_m, tex: string) => `\\(${collapse(tex)}\\)`);
}

/**
 * Quinta rodada: partes salvas como HTML (editor rich text) trazem linhas de
 * tabela/diagrama dentro de <p>| ... |</p>, <li>$$ item</li>, <h2> etc. O
 * parser de blocos é por linhas markdown, então essas linhas nunca casavam
 * com tabela/lista/título. Desembrulha os blocos HTML para linhas markdown,
 * preservando o HTML inline (span/strong/code) dentro de cada linha.
 * <p>/<div> comuns (prosa rica) ficam como estão; só desembrulha quando o
 * conteúdo é linha de tabela, diagrama, math ou checklist.
 */
function unwrapHtmlBlocks(text: string): string {
  if (!/<(?:p|div|li|h[1-6]|ul|ol|blockquote|pre)\b/i.test(text)) return text;
  const innerNeedsLines = (inner: string) => {
    const plain = inner.replace(/<[^>]+>/g, ' ');
    return plain.includes('|') || /[│┌┐└┘├┤┬┴┼─═║╔╗╚╝▼▲►◄]/.test(plain)
      || /^\s*(?:\$\$|\[[ xX]\])/.test(plain)
      || /^\s*[*•](?:\s|$)/.test(plain) || /^\s*\*\S+;\s*$/.test(plain)
      || /^\s*#{1,6}\s/.test(plain);
  };
  // Lista HTML numerada (com start) ou aninhada vira markdown indentado,
  // preservando nível e numeração; ul plana segue o caminho antigo abaixo.
  // Antes todo <li> virava '- ' e a hierarquia/numeração se perdia.
  const convertHtmlLists = (html: string): string => {
    const hasOl = /<ol\b/i.test(html);
    const opens = [...html.matchAll(/<(ul|ol)\b[^>]*>|<\/(ul|ol)\s*>/gi)];
    let depthScan = 0; let nested = false;
    for (const t of opens) { depthScan += t[0].startsWith('</') ? -1 : 1; if (depthScan > 1) nested = true; }
    if (!hasOl && !nested) return html;
    const stack: Array<{ ordered: boolean; counter: number }> = [];
    let trimNextText = false;
    return html.replace(/<\/?(?:ul|ol|li|p|div)\b[^>]*>|[^<]+|</gi, (token) => {
      const tag = token.match(/^<(\/?)(ul|ol|li|p|div)\b([^>]*)>$/i);
      if (!tag) {
        if (stack.length && !token.trim()) return '';
        const outText = trimNextText ? token.replace(/^\s+/, '') : token;
        trimNextText = false;
        return outText;
      }
      const [, closing, nameRaw, attrs] = tag;
      const name = nameRaw.toLowerCase();
      if (name === 'p' || name === 'div') return stack.length ? ' ' : token;
      if (name === 'ul' || name === 'ol') {
        if (closing) { stack.pop(); return '\n'; }
        const startAttr = attrs.match(/\bstart\s*=\s*["']?(\d+)/i);
        stack.push({ ordered: name === 'ol', counter: startAttr ? Number(startAttr[1]) : 1 });
        return '\n';
      }
      // li
      if (closing) return '\n';
      const frame = stack[stack.length - 1];
      if (!frame) return '\n- ';
      const valueAttr = attrs.match(/\bvalue\s*=\s*["']?(\d+)/i);
      if (valueAttr) frame.counter = Number(valueAttr[1]);
      const marker = frame.ordered ? `${frame.counter++}. ` : '- ';
      trimNextText = true;
      return `\n${'  '.repeat(Math.max(0, stack.length - 1))}${marker}`;
    });
  };
  let out = convertHtmlLists(text)
    .replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1\s*>/gi,
      (_m, level: string, inner: string) => `\n\n${'#'.repeat(Number(level))} ${inner.replace(/<\/?(?:p|div)\b[^>]*>/gi, ' ').trim()}\n\n`)
    .replace(/<pre\b[^>]*>([\s\S]*?)<\/pre\s*>/gi, (full, inner: string) => {
      const plain = inner.replace(/<\/?code\b[^>]*>/gi, '');
      const isDiagram = isDiagramText(plain);
      return (plain.includes('|') && /-{3,}/.test(plain)) || isDiagram ? `\n\n${plain.trim()}\n\n` : full;
    })
    .replace(/<li\b[^>]*>([\s\S]*?)<\/li\s*>/gi, (_m, inner: string) =>
      /[|│┌┐└┘├┤┬┴┼─═║╔╗╚╝▼▲►◄]/.test(inner.replace(/<[^>]+>/g, ' '))
        ? `\n${inner.replace(/<\/?(?:p|div)\b[^>]*>/gi, '\n').trim()}\n`
        : `\n- ${inner.replace(/<\/?(?:p|div)\b[^>]*>/gi, ' ').trim()}`)
    .replace(/<\/?(?:ul|ol)\b[^>]*>/gi, '\n')
    .replace(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote\s*>/gi,
      (_m, inner: string) => innerNeedsLines(inner)
        ? `\n\n${inner.replace(/<\/?(?:p|div)\b[^>]*>/gi, '\n').trim()}\n\n`
        : `\n\n> ${inner.replace(/<\/?(?:p|div)\b[^>]*>/gi, ' ').trim()}\n\n`);
  // <p>/<div> aninhados (<div><div><p>|...|<br>|---|</p></div></div>):
  // desembrulha do mais interno para fora, repetindo até estabilizar.
  for (let pass = 0; pass < 5; pass++) {
    const next = out.replace(/<(p|div)\b[^>]*>((?:(?!<\/?(?:p|div)\b)[\s\S])*?)<\/\1\s*>/gi,
      (full, _tag: string, inner: string) => (innerNeedsLines(inner) ? `\n${inner.trim()}\n` : full));
    if (next === out) break;
    out = next;
  }
  return out;
}

/** Quebra o conteúdo de uma seção em blocos tipados. */
function parseBlocks(rawInput: string, depth = 0): Block[] {
  const blocks: Block[] = [];
  if (!rawInput) return blocks;
  let pre = removeEditorialPlaceholders(normalizeExoticChars(normalizeMarkdownEscapes(depth === 0 ? cutRepeatedNpRestart(rawInput) : rawInput)))
    .replace(/<(https?:\/\/[^\s<>]+)>/g, '[$1]($1)')
    .replace(/<([\w.+-]+@[\w-]+\.[\w.-]+)>/g, '[$1](mailto:$1)');
  // Conteúdo salvo com quebras literais (\n) em vez de quebras reais.
  const literalBreaks = (pre.match(/\\n/g) || []).length;
  const realBreaks = (pre.match(/\n/g) || []).length;
  if (literalBreaks >= 3 && realBreaks < literalBreaks / 2) {
    pre = pre.replace(/\\n/g, '\n').replace(/\\t/g, '\t');
  }
  pre = pre
    // Cercas escapadas \`\`\`text viram cerca de verdade
    .replace(/^([ \t]*)(?:\\`){3,}/gm, '$1```')
    // <br> como quebra de linha (tabelas/listas coladas por importador)
    .replace(/<br\s*\/?>/gi, '\n');
  // Math antes de tudo: blocos \\[...\\] partidos em linhas viram $$...$$ numa linha.
  pre = pre.split(/(^```[\s\S]*?^```|^~~~[\s\S]*?^~~~)/gm)
    .map((part) => (/^(```|~~~)/.test(part) ? part : normalizeMathBlocks(part)))
    .join('');
  // Auditoria 23/12/2026: glossário salvo sem linha em branco entre termos
  // (29/56 apostilas) virava um parágrafo corrido — cada **Termo** — abre
  // parágrafo próprio. Setext (Título/===) vira heading; definição de
  // footnote some e a marca [^n] não vaza; link de referência resolve.
  {
    const refDefs = new Map<string, string>();
    pre = pre.replace(/^\[([^\]]+)\]:\s*(\S+)\s*$/gm, (_m, id: string, url: string) => {
      refDefs.set(id.toLowerCase(), url);
      return '';
    });
    if (refDefs.size) {
      pre = pre.replace(/\[([^\]]+)\]\[([^\]]+)\]/g, (full, text: string, id: string) => {
        const url = refDefs.get(id.toLowerCase());
        return url ? `[${text}](${url})` : full;
      });
    }
    pre = pre
      .replace(/^\[\^[^\]]+\]:.*$/gm, '')
      .replace(/\[\^[^\]]+\]/g, '');
    const outLines: string[] = [];
    let inFence = false;
    for (const line of pre.split('\n')) {
      if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
      const prev = outLines[outLines.length - 1] ?? '';
      if (!inFence && /^\*\*[^*\n]{1,80}\*\*\s*[—–-]\s/.test(line.trim())
        && prev.trim() && !/^#{1,6}\s/.test(prev.trim())) {
        outLines.push('');
      }
      if (!inFence && /^={3,}\s*$/.test(line.trim()) && prev.trim()
        && !/^#{1,6}\s/.test(prev.trim())) {
        outLines[outLines.length - 1] = `## ${prev.trim()}`;
        continue;
      }
      outLines.push(line);
    }
    pre = outLines.join('\n');
  }
  const raw = wrapInferredCodeBlocks(pre);
  const htmlTables: string[] = [];
  const tableToken = (index: number) => `${HTML_TABLE_TOKEN_PREFIX}${index}__`;
  const extractHtmlTables = (text: string) => extractHtmlTableFragments(text, tableToken, htmlTables);

  // 1) Extrai blocos de código triplos
  const codeRe = /(?:`{3,}|~{3,})[ \t]*([\w+-]*)[^\n]*\n?([\s\S]*?)(?:`{3,}|~{3,})/g;
  let lastIdx = 0;
  let m: RegExpExecArray | null;
  const segments: { text: string; isCode?: { lang: string; code: string } }[] = [];

  while ((m = codeRe.exec(raw)) !== null) {
    if (m.index > lastIdx) segments.push({ text: raw.slice(lastIdx, m.index) });
    segments.push({ text: '', isCode: { lang: (m[1] || 'text').toLowerCase(), code: m[2].replace(/\n$/, '') } });
    lastIdx = m.index + m[0].length;
  }
  if (lastIdx < raw.length) segments.push({ text: raw.slice(lastIdx) });

  for (const seg of segments) {
    if (seg.isCode) {
      const { lang, code } = seg.isCode;
      // Cerca só com desenho box-drawing/fita é diagrama, não código:
      // pre limpo, sem cabeçalho "Código · N linhas" nem pipes de tabela.
      const plainCode = code.replace(/<[^>]+>/g, '');
      const isFitaDiagram = isDiagramText(plainCode);
      if (isFitaDiagram) {
        blocks.push({
          type: 'diagram',
          code: plainCode.replace(/\|/g, '│').split('\n').map((l) => l.replace(/\s+$/, '')).join('\n').trim(),
        });
        continue;
      }
      // Seção inteira salva dentro de cerca markdown/text: renderiza o
      // markdown interno em vez de mostrar ###, ** e tabelas crus.
      const mdSignals = (code.match(/^#{1,6}\s/gm) || []).length
        + (code.match(/\*\*[^*]+\*\*/g) || []).length
        + (code.match(/^\|.*\|$/gm) || []).length
        + (code.match(/^[-*+]\s+\S/gm) || []).length;
      const codeSignals = (code.match(/\b(function|const|let|var|return|import|class|def|public|private)\b|[{};]\s*$/gm) || []).length;
      // Bloco longo (ex.: 131 linhas) com título markdown e prosa, sem cara
      // de código, é documento salvo em cerca — renderiza, não mostra cru.
      const longProseDoc = code.split('\n').length >= 25
        && /^#{1,6}\s/m.test(code) && codeSignals <= 2;
      const looksLikeMarkdownDoc = (/^(#{1,6}\s|\|.*\||[-*+]\s|\d+[.)]\s)/m.test(code) && mdSignals >= 2) || longProseDoc;
      if (['markdown', 'md', 'text', ''].includes(lang) && looksLikeMarkdownDoc && depth < 2) {
        blocks.push(...parseBlocks(code, depth + 1));
      } else {
        blocks.push({ type: 'code', lang, code: code.split('\n').filter((l,idx,a)=>!(l.trim() && l===a[idx-1])).join('\n') });
      }
      continue;
    }

    const lines = unwrapHtmlBlocks(extractHtmlTables(seg.text)).split('\n');
    let i = 0;
    let paragraph: string[] = [];

    const flushParagraph = () => {
      const t = paragraph.join('\n').trim();
      if (t) {
        // Detecção de AudioQuiz: [quiz:QUIZ_ID] ou <audio-player ... /> na linha
        const quizMatch = t.match(/^\[quiz:([a-f\d-]+)\]$/i);
        const player = parseAudioPlayerTag(t);
        const isOnlyPlayer = t.match(AUDIO_PLAYER_TAG_RE)?.[0] === t;
        
        if (quizMatch) {
          blocks.push({ type: 'audio-quiz', aulaId: 'inline-aula', quizId: quizMatch[1] });
        } else if (player && isOnlyPlayer) {
          blocks.push({
            type: 'audio',
            label: player.label,
            url: player.url,
          });
        } else {
          blocks.push({ type: 'paragraph', content: t });
        }
      }
      paragraph = [];
    };

    // Helpers de tabela pipe (markdown ou HTML desembrulhado). Células podem
    // trazer <span> de estilo — inclusive span vazio fingindo coluna vazia —
    // então detecção e "vazio" olham o texto sem tags.
    const plainCell = (c: string) => c.replace(/<[^>]+>/g, '').replace(/&nbsp;/gi, ' ').trim();
    const stripRowPrefix = (t: string) => t.trim()
      .replace(/^(?:<\/?(?:p|div|li|span)\b[^>]*>\s*)+(?=\|)/i, '')
      .replace(/(?<=\|)\s*(?:<\/(?:p|div|li|span)>\s*)+$/i, '')
      .replace(/^(?:>\s*)+(?=\|)/, '')
      .replace(/^(?:[-*+]|\d+[.)])\s*(?=\|)/, '')
      .replace(/^#{1,6}\s*(?=\|)/, '');
    const isTableRow = (rawT: string) => {
      const t = plainCell(stripRowPrefix(rawT));
      return t.includes('|') && t.split('|').length >= 2 && /[A-Za-zÀ-ÿ0-9]/.test(t);
    };
    const isTableSep = (rawT: string) => {
      const t = plainCell(stripRowPrefix(rawT));
      return /^[|\s:.-]+$/.test(t) && t.includes('-') && t.includes('|');
    };
    // Pipes duplicados ('|| Conceito || Definição ||') normalizam; células
    // vazias (ou só <span></span>) viram '' para a compactação de colunas.
    const splitRowRaw = (rawT: string) => stripRowPrefix(rawT)
      .replace(/\\\|/g, '\u0001')
      .replace(/\|{2,}/g, '|')
      .replace(/^\|/, '').replace(/\|$/, '')
      .split('|')
      .map((c) => {
        const cell = c.trim().replace(/\u0001/g, '|');
        return plainCell(cell) === '' ? '' : cell;
      });
    const dropEmptyExtremes = (cells: string[]) => {
      const out = [...cells];
      while (out.length > 1 && out[0] === '') out.shift();
      while (out.length > 1 && out[out.length - 1] === '') out.pop();
      return out;
    };
    const splitRow = (rawT: string) => dropEmptyExtremes(splitRowRaw(rawT));

    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();

      // linha vazia
      if (!trimmed) { flushParagraph(); i++; continue; }

      const htmlTableMatch = trimmed.match(/^__DECODE_HTML_TABLE_(\d+)__$/);
      if (htmlTableMatch) {
        flushParagraph();
        const html = htmlTables[Number(htmlTableMatch[1])];
        if (html) blocks.push({ type: 'html-table', html });
        i++;
        continue;
      }

      // vídeo incorporado (iframe do YouTube/Vimeo ou <video>) em linha própria
      const embedMatch = trimmed.match(/<(?:iframe|video)\b[^>]*\bsrc=["']([^"']+)["'][^>]*>(?:\s*<\/(?:iframe|video)\s*>)?/i);
      if (embedMatch && /^https:\/\//i.test(embedMatch[1])) {
        flushParagraph();
        const before = trimmed.slice(0, embedMatch.index).trim();
        const after = trimmed.slice((embedMatch.index ?? 0) + embedMatch[0].length).trim();
        if (before) blocks.push({ type: 'paragraph', content: before });
        blocks.push({ type: 'embed', url: embedMatch[1] });
        if (after) paragraph.push(after);
        i++; continue;
      }

      // divisor horizontal
      if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(trimmed)) {
        flushParagraph();
        blocks.push({ type: 'divider' });
        i++; continue;
      }

      // Separadora de tabela solta (cabeçalho consumido/perdido no dado)
      // nunca é conteúdo: descarta em vez de exibir os traços crus.
      if (isTableSep(trimmed)) { i++; continue; }

      // heading hash residual; conteúdos antigos podem ter salvo o áudio dentro do título.
      // Linha de tabela salva como heading (## | Campo | Valor |) NÃO é título:
      // cai na detecção de tabela abaixo (stripRowPrefix remove os #).
      // Item de lista salvo como heading (## * VLANs;) vira item, sem o *.
      const hMatch = trimmed.match(/^(#{1,6})\s*(.+)$/);
      if (hMatch && isTableSep(trimmed)) { i++; continue; }
      if (hMatch && /^[*+\-•](?!\*)\s*\S/.test(hMatch[2].trim())) {
        flushParagraph();
        blocks.push({ type: 'list', items: [{ content: hMatch[2].trim().replace(/^[*+\-•](?!\*)\s*/, '') }], ordered: false });
        i++; continue;
      }
      if (hMatch && !isTableRow(trimmed)) {
        flushParagraph();
        const embedded = splitEmbeddedAudioPlayer(hMatch[2]);
        if (embedded) {
          const headingContent = normalizeHeadingText([embedded.before, embedded.after].filter(Boolean).join(' '));
          if (headingContent) {
            if (shouldIncludeInToc(headingContent)) {
              blocks.push({ type: 'heading', level: hMatch[1].length, content: headingContent });
            } else {
              blocks.push({ type: 'paragraph', content: headingContent });
            }
          }
          blocks.push({ type: 'audio', label: embedded.audio.label, url: embedded.audio.url });
        } else if (/[;]$/.test(hMatch[2].trim()) || /^[a-z]\)\s/.test(hMatch[2].trim())
          // Item de lista salvo como heading que é frase completa terminada
          // em ponto ('Depois tentam transmitir novamente.', 'A transmissão
          // ocorre.') não é título: rebaixa para parágrafo. Título numerado
          // ('1. Introdução.') e Resumo/Glossário ficam como heading.
          || (() => {
            const plain = hMatch[2].trim().replace(/<[^>]+>/g, '').trim();
            if (!/\.$/.test(plain) || /^\d+(?:\.\d+)*[.)]\s/.test(plain)) return false;
            if (/^(?:resumo|gloss[aá]rio)\b/i.test(plain)) return false;
            const words = plain.replace(/\.$/, '').split(/\s+/);
            return words.length >= 2;
          })()) {
          blocks.push({ type: 'paragraph', content: hMatch[2].trim() });
        } else {
          const headingContent = normalizeHeadingText(hMatch[2]);
          if (headingContent) {
            if (shouldIncludeInToc(headingContent)) {
              blocks.push({ type: 'heading', level: hMatch[1].length, content: headingContent });
            } else {
              blocks.push({ type: 'paragraph', content: headingContent });
            }
          }
        }
        i++; continue;
      }

      // Conteúdos antigos também podem ter salvo o player no meio de um parágrafo.
      // Separa o áudio do texto para que ambos permaneçam visíveis e interativos.
      const embeddedAudio = splitEmbeddedAudioPlayer(trimmed);
      if (embeddedAudio) {
        flushParagraph();
        if (embeddedAudio.before) blocks.push({ type: 'paragraph', content: embeddedAudio.before });
        blocks.push({ type: 'audio', label: embeddedAudio.audio.label, url: embeddedAudio.audio.url });
        if (embeddedAudio.after) paragraph.push(embeddedAudio.after);
        i++; continue;
      }

      // imagem ou áudio em linha própria
      // Aceita <img src="..." width="50%" align="left" data-float="left" data-mx="12" data-my="0" /> também
      const htmlImgMatch = trimmed.match(/^<img\b([^>]*)\/?>$/i);
      if (htmlImgMatch) {
        const attrsStr = htmlImgMatch[1];
        const get = (name: string) => {
          const wanted = name.trim().toLowerCase();
          if (!wanted || wanted.length > 64) return '';
          const attributeRe = /([A-Za-z0-9_-]+)\s*=\s*"([^"]*)"/gi;
          let match: RegExpExecArray | null;
          while ((match = attributeRe.exec(attrsStr)) !== null) {
            if (match[1].toLowerCase() === wanted) return match[2];
          }
          return '';
        };
        const url = get('src');
        if (url) {
          flushParagraph();
          const alignAttr = (get('align') || get('data-align') || 'center').toLowerCase();
          const floatAttr = (get('data-float') || 'none').toLowerCase();
          const align: 'left' | 'center' | 'right' =
            alignAttr === 'left' || alignAttr === 'right' ? alignAttr : 'center';
          const float: 'none' | 'left' | 'right' =
            floatAttr === 'left' || floatAttr === 'right' ? floatAttr : 'none';
          const widthRaw = get('width');
          const width = widthRaw ? (/^\d+$/.test(widthRaw) ? `${widthRaw}px` : widthRaw) : null;
          const mx = parseInt(get('data-mx') || '0', 10) || 0;
          const my = parseInt(get('data-my') || '0', 10) || 0;
          blocks.push({
            type: 'image',
            alt: get('alt') || '',
            url,
            width,
            align,
            float,
            marginX: mx,
            marginY: my,
          });
          i++; continue;
        }
      }

      const imgMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
      if (imgMatch) {
        flushParagraph();
        const url = imgMatch[2]; const label = imgMatch[1];
        if (AUDIO_RE.test(url)) blocks.push({ type: 'audio', label: label || 'Áudio explicativo', url });
        else blocks.push({ type: 'image', alt: label, url });
        i++; continue;
      }
      const audioMatch = trimmed.match(/^\[(?:áudio|audio)[^\]]*\]\(([^)]+)\)$/i);
      if (audioMatch) {
        flushParagraph();
        blocks.push({ type: 'audio', label: 'Áudio explicativo', url: audioMatch[1] });
        i++; continue;
      }
      if (/^https?:\/\/\S+$/.test(trimmed) && AUDIO_RE.test(trimmed)) {
        flushParagraph();
        blocks.push({ type: 'audio', label: 'Áudio explicativo', url: trimmed });
        i++; continue;
      }

      // diagrama ASCII com pipes (fita): setas/caixas nas linhas vizinhas.
      // A fita pode vir como "tabela" (cabeçalho + separadora + linha de ▼),
      // então olha algumas linhas à frente antes de deixar virar tabela torta.
      const nearby = lines.slice(i, i + 5).map((l) => l.trim());
      const asciiNear = nearby.slice(0, 3).some(t=>/[│┌┐└┘├┤┬┴┼─═║╔╗╚╝▼▲►◄]/.test(t))
        || (nearby.some((t) => /FITA|CABE[ÇC]A DE LEITURA/i.test(t)) && nearby.some((t) => /[▼▲│]/.test(t)));
      if (asciiNear && (trimmed.includes('|') || /[▼▲│]/.test(trimmed))) {
        flushParagraph();
        const art: string[] = [];
        const isArtLine = (l: string) => /[│┌┐└┘├┤┬┴┼─═║╔╗╚╝▼▲►◄|]/.test(l)
          || /^[A-ZÀ-Ú][A-ZÀ-Ú ]{2,}$/.test(l.trim().replace(/<\/?(?:p|div)\b[^>]*>/gi, '').trim());
        while (i < lines.length) {
          if (!lines[i].trim()) {
            // Linha em branco entre as linhas do diagrama (cada uma num <p>)
            let j = i + 1;
            while (j < lines.length && !lines[j].trim()) j++;
            if (j < lines.length && j - i <= 2 && isArtLine(lines[j])) { i = j; continue; }
            break;
          }
          if (!isArtLine(lines[i])) break;
          art.push(lines[i].replace(/<[^>]+>/g, '').replace(/\|/g, '│').replace(/\s+$/, ''));
          i++;
        }
        if (art.length) blocks.push({ type: 'diagram', code: art.join('\n') });
        continue;
      }

      // tabela markdown: detecta cabeçalho + separador.
      // Formato quebrado da Parte 4: cabeçalho com colunas vazias no meio
      // ('| | CONCEITO | | DEFINIÇÃO | | |') e corpo alternando termo fora
      // dos pipes ('Algoritmo') com linha só da definição ('| | Coleção...').
      // Nesse modo as colunas vazias são compactadas e a linha é reconstruída
      // juntando termo + definição. Tabela normal preserva células vazias.
      const normalizeTableRow = (rawT: string, headerLen: number, compact: boolean) => {
        let cells = compact
          ? splitRowRaw(rawT).filter((c) => c !== '')
          : splitRow(rawT);
        if (cells.length > headerLen) {
          cells = [...cells.slice(0, headerLen - 1), cells.slice(headerLen - 1).join(' ')];
        }
        while (cells.length < headerLen) cells.push('');
        return cells;
      };
      const termOutsidePipes = (idx: number, headerLen: number, compact: boolean) => {
        // Linha curta sem pipes seguida de linha pipe "deficiente"
        // (menos células úteis que o cabeçalho) = termo + definição.
        const term = plainCell(lines[idx].trim())
          .replace(/^#{1,6}\s+/, '')
          .replace(/^[*+\-•]\s+/, '')
          .trim();
        if (!term || term.length > 80 || term.includes('|')) return null;
        if (/[.!?:]$/.test(term) || /^(?:[-*+]|\d+[.)])\s/.test(lines[idx].trim())) return null;
        let j = idx + 1;
        while (j < lines.length && !lines[j].trim()) j++;
        if (j >= lines.length || j - idx > 3) return null;
        const next = lines[j].trim();
        if (!isTableRow(next) || isTableSep(next)) return null;
        const cells = compact
          ? splitRowRaw(next).filter((c) => c !== '')
          : splitRow(next).filter((c) => c !== '');
        if (cells.length === 0 || cells.length >= headerLen) return null;
        const row = [term, ...cells];
        while (row.length < headerLen) row.push('');
        return { row: row.slice(0, headerLen), nextIdx: j + 1 };
      };
      // Coleta unificada (7ª rodada): a separadora pode vir em QUALQUER
      // posição — logo após o cabeçalho, depois da 1ª linha de dados ou
      // repetida no meio — e linhas podem vir separadas por brancos ou
      // como headings (## | IP | MAC |). Separadora é sempre descartada,
      // nunca vira linha de dados. Cabeçalho: linha antes da separadora
      // quando ela é a 2ª, ou 1ª linha com cara de rótulo; sem isso, a
      // 1ª linha de dados NÃO é promovida a cabeçalho.
      if (isTableRow(trimmed) && !isTableSep(trimmed)) {
        const firstCells = splitRow(trimmed);
        const compact = firstCells.some((c) => c === '');
        let cols = compact ? firstCells.filter((c) => c !== '').length : firstCells.length;
        // Cabeçalho com célula vazia ('| Estado | |') compacta pra 1:
        // as colunas reais vêm das linhas seguintes.
        if (cols < 2) {
          for (let k = i + 1; k < Math.min(lines.length, i + 8); k++) {
            const t = lines[k].trim();
            if (isTableRow(t) || isTableSep(t)) {
              cols = Math.max(cols, splitRowRaw(t).filter((c) => c !== '').length, splitRow(t).length);
            }
          }
        }
        if (cols >= 2) {
          const collected: string[][] = [];
          const sepAfter: number[] = [];
          let j = i;
          while (j < lines.length) {
            const t = lines[j].trim();
            if (!t) {
              let k = j + 1;
              while (k < lines.length && !lines[k].trim()) k++;
              if (k < lines.length && k - j <= 3 && (isTableRow(lines[k].trim())
                || isTableSep(lines[k].trim())
                || termOutsidePipes(k, cols, compact))) { j = k; continue; }
              break;
            }
            if (isTableSep(t)) { sepAfter.push(collected.length); j++; continue; }
            if (isTableRow(t)) {
              const cells = normalizeTableRow(t, cols, compact);
              // Linha com nº de colunas incompatível encerra a tabela
              // (exceto a 1ª, que define as colunas).
              const useful = compact
                ? splitRowRaw(t).filter((c) => c !== '').length
                : splitRow(t).length;
              if (collected.length && useful > cols + 1) break;
              collected.push(cells);
              j++;
              continue;
            }
            const rebuilt = collected.length ? termOutsidePipes(j, cols, compact) : null;
            if (rebuilt) { collected.push(rebuilt.row); j = rebuilt.nextIdx; continue; }
            break;
          }
          const isLabelRow = (cells: string[]) => cells.every((c) => {
            const plain = plainCell(c);
            if (!plain || plain.length > 42 || /[.!?;:]$/.test(plain)) return false;
            const words = plain.split(/\s+/);
            if (words.length > 4) return false;
            return words.every((w) => !/^[a-zà-ÿ]{3,}$/.test(w) || /^(de|da|do|das|dos|e|a|o|em|para|por)$/.test(w));
          });
          if (collected.length >= 2 && (sepAfter.length > 0 || collected.length >= 3
            || (collected.length === 2 && /^\|.*\|$/.test(lines[i].trim()) && /^\|.*\|$/.test((lines[i + 1] || '').trim())))) {
            flushParagraph();
            // Separadora logo após a 1ª linha só confirma cabeçalho se a
            // linha não tiver cara de dado (célula longa/frase completa):
            // cabeçalho perdido + separadora após o 1º dado não promove.
            const firstLooksLikeData = collected[0].some((c) => {
              const plain = plainCell(c);
              return plain.length > 55 || plain.split(/\s+/).length > 6 || /[.!?]$/.test(plain);
            });
            const headerIsFirst = isLabelRow(collected[0])
              || (sepAfter.includes(1) && !firstLooksLikeData);
            blocks.push({
              type: 'table',
              header: headerIsFirst ? collected[0] : Array(cols).fill(''),
              rows: headerIsFirst ? collected.slice(1) : collected,
            });
            i = j;
            continue;
          }
        }
      }

      // diagrama ASCII (caixas/setas): desenho monoespaçado, nunca tabela
      const isAsciiArt = (t: string) => /[│┌┐└┘├┤┬┴┼─═║╔╗╚╝▼▲►◄]/.test(t)
        || /\+[-=]{2,}\+/.test(t)
        || /[-─]{2,}>/.test(t)
        || /--\S{0,4}-->/.test(t);
      if (isAsciiArt(trimmed) && isDiagramText(lines.slice(i, i + 8).join('\n'))) {
        flushParagraph();
        const art: string[] = [];
        while (i < lines.length) {
          const t = lines[i];
          if (!t.trim()) break;
          if (!isAsciiArt(t.trim()) && !/^\s*\|.*\|\s*$/.test(t) && !/^\s*[▼▲►◄^|]\s*$/.test(t)
            && !/^\s*[|+][\s|+\-^]*$/.test(t)
            && !/\(\s*q\d+\s*\)/.test(t)) break;
          art.push(t.replace(/<[^>]+>/g, '').replace(/\|/g, '│').replace(/\s+$/, ''));
          i++;
        }
        if (art.length) blocks.push({ type: 'diagram', code: art.join('\n') });
        continue;
      }

      // blockquote
      if (/^>\s?/.test(trimmed)) {
        flushParagraph();
        const buf: string[] = [];
        while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
          buf.push(lines[i].trim().replace(/^>\s?/, ''));
          i++;
        }
        blocks.push({ type: 'quote', content: buf.join(' ') });
        continue;
      }

      // checklist Redes: marcador '*' solto em linha própria antes de cada
      // item ('*\nO que é uma rede...;\n*\nCamadas...;') vira lista de verdade.
      const isLoneMarker = (t: string) => /^(?:[-+•]\s*)?[*•]$/.test(plainCell(t));
      if (isLoneMarker(trimmed)) {
        const items: string[] = [];
        let j = i;
        while (j < lines.length) {
          if (!isLoneMarker(lines[j].trim())) break;
          let k = j + 1;
          while (k < lines.length && !lines[k].trim()) k++;
          if (k >= lines.length || k - j > 3) break;
          const itemLine = lines[k].trim();
          if (isLoneMarker(itemLine) || isTableRow(itemLine)) break;
          items.push(itemLine
            .replace(/<\/?(?:p|div|li)\b[^>]*>/gi, '')
            .replace(/^#{1,6}\s*/, '')
            .replace(/^[*+•](?!\*)\s*/, '')
            .trim());
          j = k + 1;
          while (j < lines.length && !lines[j].trim()) j++;
        }
        if (items.length) {
          flushParagraph();
          blocks.push({ type: 'list', items: items.map((content) => ({ content })), ordered: false });
          i = j;
          continue;
        }
      }

      // Lista (não-ordenada ou ordenada) com hierarquia por indentação e
      // número inicial respeitado: antes o trim achatava subitens no nível
      // de cima e toda lista numerada recomeçava do 1 (start descartado).
      type ListLine = { indent: number; ordered: boolean; number: number; content: string };
      const parseListLine = (raw: string): ListLine | null => {
        const expanded = raw.replace(/\t/g, '    ');
        const indent = expanded.match(/^ */)?.[0].length ?? 0;
        const t = expanded.trim();
        const o = t.match(/^(\d+)[.)]\s+(.+)$/);
        if (o) return { indent, ordered: true, number: Number(o[1]), content: o[2] };
        const u = t.match(/^(?:[*+\-•]\s+|\*(?![*\s<])\s*)(.+)$/);
        if (u) return { indent, ordered: false, number: 0, content: u[1] };
        return null;
      };
      const firstListLine = parseListLine(line);
      if (firstListLine) {
        flushParagraph();
        // Item com marcador duplicado ('- * NAT;') perde o segundo marcador;
        // item que é só o marcador ('- *', de <li>*</li>) é descartado.
        const cleanItem = (raw: string) => raw.trim().replace(/^[*+•](?!\*)\s*/, '').trim();
        const parseListAt = (startIdx: number, baseIndent: number): { data: ListData; next: number } => {
          const first = parseListLine(lines[startIdx])!;
          const data: ListData = {
            items: [],
            ordered: first.ordered,
            ...(first.ordered ? { start: first.number } : {}),
          };
          let idx = startIdx;
          while (idx < lines.length) {
            const rawLine = lines[idx];
            const t = rawLine.trim();
            if (!t) {
              // Linha em branco dentro da lista: continua se o próximo
              // conteúdo é item (mesmo nível ou subitem) ou continuação
              // indentada; senão a lista termina aqui.
              let k = idx + 1;
              while (k < lines.length && !lines[k].trim()) k++;
              const peek = k < lines.length ? parseListLine(lines[k]) : null;
              const peekIndent = k < lines.length
                ? (lines[k].replace(/\t/g, '    ').match(/^ */)?.[0].length ?? 0) : 0;
              if (data.items.length && k < lines.length && k - idx <= 3
                && ((peek && peek.indent >= baseIndent) || peekIndent > baseIndent)) { idx = k; continue; }
              break;
            }
            const item = parseListLine(rawLine);
            if (item) {
              if (item.indent < baseIndent) break;
              if (item.indent >= baseIndent + 2) {
                // Sublista do último item (recursão no nível dela).
                if (!data.items.length) break;
                const sub = parseListAt(idx, item.indent);
                if (sub.next <= idx) break;
                const parent = data.items[data.items.length - 1];
                parent.children = [...(parent.children ?? []), sub.data];
                idx = sub.next;
                continue;
              }
              if (item.ordered !== data.ordered) break;
              const content = cleanItem(item.content);
              if (content && !/^[*•]$/.test(content)) data.items.push({ content });
              idx++;
              continue;
            }
            // Continuação do último item: linha indentada, ou linha colada
            // seguida de novo item do mesmo tipo (quebra de linha do autor).
            const indent = rawLine.replace(/\t/g, '    ').match(/^ */)?.[0].length ?? 0;
            const nextItem = idx + 1 < lines.length ? parseListLine(lines[idx + 1]) : null;
            if (data.items.length && !/^#{1,6}\s/.test(t) && !isTableRow(t)
              && (indent > baseIndent
                || (nextItem && nextItem.ordered === data.ordered && nextItem.indent <= baseIndent + 1))) {
              const last = data.items[data.items.length - 1];
              last.content = `${last.content} ${t}`;
              idx++;
              continue;
            }
            break;
          }
          return { data, next: idx };
        };
        const parsed = parseListAt(i, firstListLine.indent);
        if (parsed.data.items.length) blocks.push({ type: 'list', ...parsed.data });
        i = Math.max(parsed.next, i + 1);
        continue;
      }

      // callout (Importante: / Dica: / Atenção: ...)
      const calloutMatch = trimmed.match(/^\*?\*?(Importante|Dica|Atenção|Atencao|Observação|Observacao|Nota|Cuidado):\*?\*?\s+(.+)$/i);
      if (calloutMatch) {
        flushParagraph();
        const { kind, title } = calloutKind(calloutMatch[1]);
        blocks.push({ type: 'callout', kind, title, content: calloutMatch[2] });
        i++; continue;
      }

      // ==destaque== em linha solta vira callout info
      const highlightMatch = trimmed.match(/^==(.+)==$/);
      if (highlightMatch) {
        flushParagraph();
        blocks.push({ type: 'callout', kind: 'info', title: 'Destaque', content: highlightMatch[1] });
        i++; continue;
      }

      paragraph.push(line);
      i++;
    }
    flushParagraph();
  }

  const merged: Block[] = [];
  for (const b of blocks) {
    const prev = merged[merged.length - 1];
    // Listas vizinhas do mesmo tipo fundem; numerada só funde quando a
    // numeração continua (1,2 + 3) — um novo start explícito (ex.: 7)
    // é lista nova e o número dele é respeitado, não renumerado.
    const continuesNumbering = b.type === 'list' && prev?.type === 'list'
      && (!b.ordered || (b.start ?? 1) === (prev.start ?? 1) + prev.items.length);
    if (b.type === 'list' && prev?.type === 'list' && prev.ordered === b.ordered && continuesNumbering) {
      prev.items.push(...b.items);
    } else {
      merged.push(b);
    }
  }
  // Deduplicação na exibição (sem apagar dados): bloco substancial
  // repetido na mesma apostila (Redes NP2+NP1, Cálculo com partes
  // repetidas) aparece uma vez só na rolagem. Só blocos longos e
  // idênticos após normalização; título órfão da cópia também sai.
  if (depth > 0) return merged;
  // Recomeço NP1/NP2 após o Resumo Final com seções já vistas (Redes:
  // '📘 APOSTILA NP1 — REDES DE COMPUTADORES' repetindo tudo): corta a
  // exibição no recomeço, sem apagar dado nenhum.
  {
    const plain = (b: Block) => (b.type === 'heading' ? b.content : '')
      .replace(/<[^>]+>/g, ' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
    const resumoIdx = merged.findIndex((b) => b.type === 'heading' && /^resumo( final)?$/.test(plain(b)));
    if (resumoIdx >= 0) {
      const seenHeadings = new Set(merged.slice(0, resumoIdx).filter((b) => b.type === 'heading').map(plain).filter(Boolean));
      for (let i = resumoIdx + 1; i < merged.length; i++) {
        if (merged[i].type !== 'heading') continue;
        if (!/apostila np[12]\b/.test(plain(merged[i]))) continue;
        const repeats = merged.slice(i + 1).some((b) => b.type === 'heading' && seenHeadings.has(plain(b)));
        if (repeats) { merged.length = i; break; }
      }
    }
  }
  const blockText = (b: Block): string => {
    switch (b.type) {
      case 'paragraph': case 'heading': case 'quote': return b.content;
      case 'list': {
        const flatten = (items: ListItem[]): string => items
          .map((it) => [it.content, ...(it.children ?? []).map((c) => flatten(c.items))].join(' '))
          .join(' ');
        return flatten(b.items);
      }
      case 'table': return [...b.header, ...b.rows.flat()].join(' ');
      case 'html-table': return b.html;
      case 'code': case 'diagram': return b.code;
      case 'callout': return `${b.title} ${b.content}`;
      default: return '';
    }
  };
  const fingerprint = (b: Block) => blockText(b)
    .replace(/<[^>]+>/g, ' ')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim().toLowerCase();
  const seen = new Set<string>();
  const keptFingerprints: string[] = [];
  const deduped: Block[] = [];
  for (let idx = 0; idx < merged.length; idx++) {
    const b = merged[idx];
    const fp = fingerprint(b);
    const substantial = fp.length >= 50 && b.type !== 'heading';
    // NP1+NP2 na mesma parte: corpo quase igual com edição leve não é
    // idêntico — similaridade alta (shingles) com tamanhos comparáveis
    // também é cópia. Bloco curto ou com conteúdo único fica.
    const nearDuplicate = substantial && fp.length >= 200 && keptFingerprints.some(
      (kept) => kept.length >= 200
        && Math.min(kept.length, fp.length) / Math.max(kept.length, fp.length) >= 0.55
        && isSubstantialDuplicateContent(kept, fp),
    );
    if (substantial && (seen.has(fp) || nearDuplicate)) {
      const prevKept = deduped[deduped.length - 1];
      if (prevKept?.type === 'heading' && seen.has(`h:${fingerprint(prevKept)}`)) deduped.pop();
      continue;
    }
    if (substantial) { seen.add(fp); keptFingerprints.push(fp); }
    if (b.type === 'heading' && fp) {
      const next = merged[idx + 1];
      const nextFp = next ? fingerprint(next) : '';
      if (seen.has(`h:${fp}`) && nextFp.length >= 50 && seen.has(nextFp)) continue;
      seen.add(`h:${fp}`);
    }
    deduped.push(b);
  }
  return deduped;
}

/* ============= Sub-componentes ============= */

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);
  const [highlighted, setHighlighted] = useState<string | null>(null);

  useEffect(() => {
    // Modo Seguro: pula o highlight (Shiki é pesado) e mostra o code "cru"
    try {
      if (sessionStorage.getItem('decode:safe-mode:enabled:v1') === '1') {
        return;
      }
    } catch { /* noop */ }
    let cancelled = false;
    highlightCode(code, lang).then((html) => {
      if (!cancelled) setHighlighted(html);
    });
    return () => { cancelled = true; };
  }, [code, lang]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      toast.success('Código copiado');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Não foi possível copiar');
    }
  };

  const LANG_LABEL: Record<string, string> = {
    csharp: 'C#', cs: 'C#', javascript: 'JavaScript', js: 'JavaScript',
    typescript: 'TypeScript', ts: 'TypeScript', tsx: 'TSX', jsx: 'JSX',
    python: 'Python', py: 'Python', java: 'Java', cpp: 'C++', c: 'C',
    html: 'HTML', css: 'CSS', scss: 'SCSS', sql: 'SQL', php: 'PHP',
    ruby: 'Ruby', go: 'Go', rust: 'Rust', kotlin: 'Kotlin', swift: 'Swift',
    bash: 'Bash', sh: 'Shell', json: 'JSON', xml: 'XML', yaml: 'YAML',
    text: 'Código',
  };
  const label = LANG_LABEL[(lang || '').toLowerCase()] || (lang ? lang.toUpperCase() : 'Código');
  const lineCount = code.split('\n').length;

  return (
    <figure className="my-5 rounded-xl border border-border/70 bg-[#22272e] overflow-hidden select-text min-w-0 max-w-full">
      <figcaption className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-b border-white/10 bg-black/20">
        <span className="flex items-center gap-2 min-w-0">
          <span className="inline-block h-2 w-2 rounded-full bg-primary/70 flex-shrink-0" />
          <span className="font-mono-label text-[10px] uppercase tracking-wider text-white/60 truncate">
            {label}
          </span>
          <span className="font-mono-label text-[10px] text-white/40 whitespace-nowrap">
            · {lineCount} linha{lineCount > 1 ? 's' : ''}
          </span>
        </span>
        <button
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium text-white/60 hover:text-white hover:bg-white/10 transition-colors flex-shrink-0"
          aria-label="Copiar código"
        >
          {copied ? <Check className="h-3 w-3 text-primary" /> : <Copy className="h-3 w-3" />}
          {copied ? 'Copiado' : 'Copiar código'}
        </button>
      </figcaption>
      {highlighted ? (
        <div
          data-allow-copy
          className="shiki-wrapper leading-relaxed select-text"
          dangerouslySetInnerHTML={{ __html: highlighted }}
        />
      ) : (
        <pre data-allow-copy className="m-0 p-3 sm:p-4 overflow-x-auto text-[12px] sm:text-[13px] leading-relaxed font-mono text-white/90 select-text max-w-full">
          <code className={`language-${lang}`}>{code}</code>
        </pre>
      )}
    </figure>
  );
}

/** Diagrama ASCII/box-drawing (fita): pre limpo, sem cabeçalho de código. */
function DiagramBlock({ code }: { code: string }) {
  return (
    <figure className="my-5 rounded-xl border border-border/70 bg-muted/30 overflow-hidden min-w-0 max-w-full">
      <pre data-allow-copy className="m-0 p-3 sm:p-4 overflow-x-auto overscroll-x-contain whitespace-pre text-[12px] sm:text-[13px] leading-relaxed font-mono text-foreground/90 select-text max-w-full">
        {code}
      </pre>
    </figure>
  );
}

function isFilenameLikeAlt(alt: string): boolean {
  const t = (alt || '').trim();
  if (!t) return true;
  if (/\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i.test(t)) return true;
  if (/^(IMG[_\-\s]?\d|Screenshot|Captura|Gemini[_ ]Generated|ChatGPT Image|image[_\-\s]?\d|photo[_\-\s]?\d|untitled)/i.test(t)) return true;
  if (/^[a-z0-9_-]{10,}$/i.test(t)) return true;
  return false;
}

function ImageBlock({
  alt,
  url,
  width,
  align = 'center',
  float = 'none',
  marginX = 0,
  marginY = 0,
}: {
  alt: string;
  url: string;
  width?: string | null;
  align?: 'left' | 'center' | 'right';
  float?: 'none' | 'left' | 'right';
  marginX?: number;
  marginY?: number;
}) {
  const [errored, setErrored] = useState(false);
  const showCaption = !isFilenameLikeAlt(alt);

  // Responsividade: em telas estreitas (sm: <640px) o aluno NÃO vê float — a
  // imagem assume largura total para legibilidade. Implementado via CSS class
  // `student-img-block` (ver index.css) que cancela float em mobile.
  const isFloating = float === 'left' || float === 'right';

  // Wrapper figure usa float quando solicitado; caso contrário, alinhamento via flex.
  const justify =
    align === 'left' ? 'justify-start' : align === 'right' ? 'justify-end' : 'justify-center';

  const figureStyle: React.CSSProperties = isFloating
    ? {
        float,
        width: width || '50%',
        maxWidth: '100%',
        margin:
          float === 'left'
            ? `${marginY}px ${Math.max(16, marginX)}px ${marginY}px 0`
            : `${marginY}px 0 ${marginY}px ${Math.max(16, marginX)}px`,
        shapeOutside: 'margin-box',
      }
    : {
        margin: marginX || marginY ? `${marginY || 16}px ${marginX}px` : undefined,
      };

  // Largura interna quando NÃO está flutuando (centralizado/alinhado)
  const innerWidthStyle: React.CSSProperties = !isFloating && width
    ? { width, maxWidth: '100%' }
    : {};

  return (
    <figure
      className={cn(
        'student-img-block',
        isFloating
          ? 'block clear-none my-2 sm:my-3'
          : cn('my-7 flex flex-col items-center gap-2.5', justify),
      )}
      style={figureStyle}
      data-float={float}
    >
      <div
        className="rounded-xl bg-white p-2 sm:p-3 border border-border/40 shadow-lg shadow-black/20"
        style={isFloating ? { width: '100%' } : { width: '100%', ...innerWidthStyle }}
      >
        {errored ? (
          <div className="flex items-center justify-center min-h-[180px] text-sm text-muted-foreground italic bg-muted/40 rounded-lg">
            Imagem indisponível
          </div>
        ) : (
          <AppImage
            src={url}
            alt={alt}
            loading="lazy"
            onError={() => setErrored(true)}
            className="block w-full h-auto rounded-lg max-h-[520px] object-contain mx-auto"
            fallbackClassName="min-h-[180px] rounded-lg"
          />
        )}
      </div>
      {showCaption && (
        <figcaption className="text-[12px] text-muted-foreground italic text-center max-w-prose leading-snug mt-1.5">
          {alt}
        </figcaption>
      )}
    </figure>
  );
}

function AudioBlock({ label, url }: { label: string; url: string }) {
  return (
    <ProfessionalAudioPlayer 
      url={url} 
      label={label || "Áudio da Aula"}
      title={label !== "Áudio explicativo" ? label : undefined}
      persistProgress={true}
    />
  );
}

function AudioQuizBlock({ aulaId, quizId }: { aulaId: string; quizId: string }) {
  type AudioQuiz = ComponentProps<typeof AudioQuizSystem>['quiz'];
  const { data: quizData, isLoading } = useQuery({
    queryKey: ['quiz', quizId],
    queryFn: async () => {
      const { data: quiz, error: quizError } = await supabase
        .from('quizzes')
        .select('id, title, min_score_percent')
        .eq('id', quizId)
        .single();
      
      if (quizError) throw quizError;

      // Questões carregadas via RPC segura (sem gabarito antes do envio)
      const { data: questions, error: qError } = await supabase
        .rpc('get_quiz_questions', { _quiz_id: quizId });

      if (qError) throw qError;

      const normalizedQuestions = Array.isArray(questions)
        ? questions.filter((question) => question && typeof question === 'object' && !Array.isArray(question))
        : [];

      return {
        ...quiz,
        questions: normalizedQuestions as unknown as AudioQuiz['questions'],
      } satisfies AudioQuiz;
    },
    enabled: !!quizId
  });

  if (isLoading) return <div className="animate-pulse h-40 bg-primary/5 rounded-xl border border-primary/10" />;
  if (!quizData) return null;

  return (
    <AudioQuizSystem 
      aula={{
        id: aulaId,
        titulo: quizData.title,
        audioUrl: '', // Será extraído do bloco de áudio anterior se necessário ou deixado vazio para pular
        questaoId: quizId
      }}
      quiz={quizData}
    />
  );
}

function CalloutBlock({ kind, title, content }: { kind: 'info' | 'tip' | 'warning'; title: string; content: string }) {
  const Icon = kind === 'tip' ? Lightbulb : kind === 'warning' ? AlertTriangle : Info;
  const colors = 
    kind === 'warning' 
      ? { bg: 'bg-destructive/5', border: 'border-destructive/40', text: 'text-destructive', icon: 'text-destructive' }
      : kind === 'tip'
      ? { bg: 'bg-emerald-500/5', border: 'border-emerald-500/40', text: 'text-emerald-500', icon: 'text-emerald-500' }
      : { bg: 'bg-primary/5', border: 'border-primary/40', text: 'text-foreground', icon: 'text-primary' };

  return (
    <aside className={cn("my-4 sm:my-6 p-4 sm:p-5 rounded-2xl border flex gap-3 sm:gap-4 transition-all duration-300 hover:shadow-md", colors.bg, colors.border)}>
      <div className={cn("mt-0.5 h-10 w-10 rounded-xl flex items-center justify-center bg-card shadow-sm shrink-0", colors.border, "border-[0.5px]")}>
        <Icon className={cn("h-5 w-5", colors.icon)} />
      </div>
      <div className="space-y-1.5 flex-1 min-w-0">
        <p className={cn("text-[11px] font-black uppercase tracking-[0.2em] opacity-80", colors.text)}>{title}</p>
        <p className="text-[15px] leading-relaxed text-foreground/90 m-0 font-medium" dangerouslySetInnerHTML={renderInline(content)} />
      </div>
    </aside>

  );
}

function QuoteBlock({ content }: { content: string }) {
  return (
    <blockquote
      className="my-5 sm:my-10 pl-4 sm:pl-8 pr-3 sm:pr-4 py-2 border-l-4 border-primary/30 italic text-foreground/80 text-[15.5px] sm:text-[17px] leading-relaxed sm:leading-loose font-medium bg-primary/5 rounded-r-2xl break-words"
      dangerouslySetInnerHTML={renderInline(content)}
    />

  );
}

function ListBlock({ items, ordered, start, depth = 0 }: ListData & { depth?: number }) {
  const nested = depth > 0;
  const children = (it: ListItem) => (it.children ?? []).map((child, ci) => (
    <ListBlock key={ci} {...child} depth={depth + 1} />
  ));
  if (ordered) {
    const first = start ?? 1;
    return (
      <ol
        start={first}
        data-list-depth={depth}
        className={nested
          ? 'my-2 ml-1 space-y-1.5 list-none'
          : 'my-4 sm:my-6 ml-1 sm:ml-2 space-y-2.5 sm:space-y-3 list-none counter-reset-decode'}
      >
        {items.map((it, idx) => (
          <li key={idx} className="pl-9 sm:pl-12 relative text-[15px] sm:text-[16px] leading-relaxed text-foreground/90 group py-1 break-words">
            <span className="absolute left-0 top-[0.2em] w-7 h-7 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl bg-accent/10 border border-border/40 text-muted-foreground font-display font-black text-[11px] sm:text-[12px] flex items-center justify-center group-hover:bg-primary/10 group-hover:text-primary transition-all duration-300 shadow-sm">
              {first + idx}
            </span>
            <span dangerouslySetInnerHTML={renderInline(it.content)} />
            {children(it)}
          </li>
        ))}
      </ol>
    );
  }
  return (
    <ul
      data-list-depth={depth}
      className={nested
        ? 'my-2 ml-1 space-y-1.5'
        : 'my-4 sm:my-6 ml-1 sm:ml-2 space-y-2.5 sm:space-y-3'}
    >
      {items.map((it, idx) => (
        <li key={idx} className="pl-7 sm:pl-10 relative text-[15px] sm:text-[16px] leading-relaxed text-foreground/90 group py-1 break-words">
          <span className={depth === 0
            ? 'absolute left-1 top-[0.6em] w-2.5 h-2.5 rounded-full border-2 border-primary/30 group-hover:bg-primary group-hover:border-primary transition-all duration-300 shadow-sm'
            : depth === 1
              ? 'absolute left-1.5 top-[0.65em] w-2 h-2 rounded-full bg-primary/40 group-hover:bg-primary transition-all duration-300'
              : 'absolute left-1.5 top-[0.65em] w-2 h-2 rounded-[2px] border border-primary/40 group-hover:bg-primary/60 transition-all duration-300'} />
          <span dangerouslySetInnerHTML={renderInline(it.content)} className="font-medium" />
          {children(it)}
        </li>
      ))}
    </ul>
  );
}

function HtmlTableBlock({ html }: { html: string }) {
  // Célula com markdown/math/link cru (**TCP**, $x^2$, [link](url)) passa
  // pelo mesmo inline do texto — antes vazava cru na tela.
  const withInlineCells = html.replace(
    /<(td|th)\b([^>]*)>([\s\S]*?)<\/\1\s*>/gi,
    (full, tag: string, attrs: string, inner: string) =>
      /\*\*|\$[^$]+\$|\[[^\]]+\]\([^)]+\)|__[^_]+__/.test(inner)
        ? `<${tag}${attrs}>${renderInline(inner).__html}</${tag}>`
        : full,
  );
  const safeHtml = cleanFinalHtml(sanitizeHtml(normalizeHtmlTableMarkup(withInlineCells)));
  const hasCells = /<(?:th|td)\b/i.test(safeHtml);

  if (!hasCells) {
    const fallbackText = html
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    console.warn('[ApostilaContentRenderer] Tabela sem células após sanitização; exibindo fallback seguro.', {
      sourceLength: html.length,
    });

    return (
      <section className="my-8 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm text-foreground/85" role="status">
        <p className="mb-2 font-semibold text-amber-700 dark:text-amber-300">Não foi possível formatar esta tabela.</p>
        <p className="whitespace-pre-wrap">{fallbackText || 'O conteúdo da tabela está indisponível.'}</p>
      </section>
    );
  }

  return (
    <div
      className="my-6 w-full max-w-full overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch] rounded-xl border border-border/70 bg-card"
      data-apostila-table-source="html"
      data-apostila-table-cells={String(countHtmlTableCells(safeHtml))}
      dangerouslySetInnerHTML={{ __html: safeHtml }}
    />
  );
}

function TableBlock({ header, rows }: { header: string[]; rows: string[][] }) {
  return (
    <div
      className="my-6 w-full max-w-full overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch] rounded-xl border border-border/70 bg-card"
      data-apostila-table-source="markdown"
      data-apostila-table-cells={String(header.length + rows.reduce((total, row) => total + row.length, 0))}
    >
      <table className="w-max min-w-full text-sm sm:text-[15px] border-collapse">
        {header.some((h) => h.replace(/<[^>]+>/g, '').trim()) && (
        <thead>
          <tr className="bg-accent/5">
            {header.map((h, i) => (
              <th
                key={i}
                className="text-left px-3 py-2.5 sm:px-4 sm:py-3 font-bold text-[10px] uppercase tracking-[0.14em] text-muted-foreground border-b border-border/40 min-w-[7rem]"
                dangerouslySetInnerHTML={renderInline(h)}
              />
            ))}
          </tr>
        </thead>
        )}
        <tbody>
          {rows.map((row, ri) => (
            <tr key={ri} className="hover:bg-accent/5 transition-colors">
              {row.map((cell, ci) => (
                <td
                  key={ci}
                  className="px-3 py-2.5 sm:px-4 sm:py-3 text-foreground/80 border-b border-border/20 align-top leading-relaxed min-w-[7rem]"
                  dangerouslySetInnerHTML={renderInline(cell)}
                />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Slug estável p/ ids de heading (suporta acentos e múltiplas ocorrências). */
function slugify(text: string): string {
  return text
    .toString()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80) || 'secao';
}

const LATEX_SYMBOL_NAMES: Record<string, string> = {
  delta: 'δ', Delta: 'Δ', alpha: 'α', beta: 'β', gamma: 'γ', theta: 'θ',
  lambda: 'λ', mu: 'μ', pi: 'π', sigma: 'σ', Sigma: 'Σ', in: '∈',
  approx: '≈', leq: '≤', geq: '≥', neq: '≠', infty: '∞', to: '→',
  times: '×', cdot: '·', div: '÷', pm: '±', sqrt: '√',
};

/** Título legível p/ sumário: LaTeX vira símbolo, sem delimitadores crus. */
function headingPlainText(content: string): string {
  return cleanLegacyChips(normalizeHeadingText(content))
    .replace(/\\[()\[\]]/g, '')
    .replace(/\\(\w+)/g, (_m, name: string) => LATEX_SYMBOL_NAMES[name] || name)
    .replace(/[{}]/g, '')
    .replace(/\$(.+?)\$/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function HeadingBlock({ level, content, id, active, number }: { level: number; content: string; id?: string; active?: boolean; number?: string }) {
  const rawText = normalizeHeadingText(content);
  if (!rawText) return null;
  // Numeração do dado pode vir toda "1." — troca pela sequência real do sumário
  // e mostra o número separado do título, sempre no mesmo lugar.
  const hadOwnNumber = /^\d+(?:\.\d+)*[.)]?\s+/.test(rawText);
  const text = hadOwnNumber && number
    ? rawText.replace(/^\d+(?:\.\d+)*[.)]?\s+/, '')
    : rawText;
  const numberChip = hadOwnNumber && number ? (
    <span data-heading-number className="mr-2 font-mono text-[0.72em] font-semibold tabular-nums text-primary/80" aria-hidden>
      {number}
    </span>
  ) : null;
  const activeCls = active ? 'apostila-heading-active text-primary' : '';
  const common = {
    id,
    'data-active': active || undefined,
    'data-heading-level': level,
  } as const;
  if (level === 1) {
    return (
      <h1 {...common} className={cn('apostila-heading font-display text-[1.45rem] sm:text-3xl font-bold mt-8 sm:mt-12 mb-3 sm:mb-5 text-foreground tracking-tight leading-tight scroll-mt-24 break-words [overflow-wrap:anywhere]', activeCls)}>
        {numberChip}<span dangerouslySetInnerHTML={renderInline(text)} />
      </h1>
    );
  }
  if (level === 2) {
    return (
      <h2 {...common} className={cn('apostila-heading font-display text-[1.2rem] sm:text-2xl font-bold mt-10 sm:mt-12 mb-3 sm:mb-4 text-foreground tracking-tight leading-snug scroll-mt-24 border-b border-border/70 pb-2.5 break-words [overflow-wrap:anywhere]', activeCls)}>
        {numberChip}<span dangerouslySetInnerHTML={renderInline(text)} />
      </h2>
    );
  }
  if (level === 3) {
    return (
      <h3 {...common} className={cn('apostila-heading font-display text-[1.05rem] sm:text-xl font-semibold mt-7 sm:mt-9 mb-2 sm:mb-2.5 text-foreground tracking-tight leading-snug scroll-mt-24 break-words [overflow-wrap:anywhere]', activeCls)}>
        {numberChip}<span dangerouslySetInnerHTML={renderInline(text)} />
      </h3>
    );
  }
  return (
    <h4 {...common} className={cn('apostila-heading font-display text-sm sm:text-base font-semibold mt-6 mb-2 text-foreground/85 tracking-wide leading-snug scroll-mt-24 break-words [overflow-wrap:anywhere]', activeCls)}>
      {numberChip}{text}
    </h4>
  );
}

/** Resumo/Glossário no fim da parte ganham destaque visual próprio. */
function specialSectionKind(content: string): 'resumo' | 'glossario' | null {
  const plain = headingPlainText(content)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/^[^A-Za-z]+/, '')
    .toLowerCase();
  if (/^glossario\b/.test(plain)) return 'glossario';
  if (/^resumo\b/.test(plain)) return 'resumo';
  return null;
}

/** Sumário clicável com hierarquia (nível 1-2 / 3 / 4+). Colapsável + destaque ativo. */
function ApostilaTOC({ items, activeId }: { items: Array<{ id: string; level: number; text: string; number: string }>; activeId?: string | null }) {
  // O conteúdo deve ser a primeira coisa visível no celular; o sumário continua disponível ao toque.
  const [open, setOpen] = useState(false);
  if (items.length < 2) return null;


  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    e.preventDefault();
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      try { history.replaceState(null, '', `#${id}`); } catch { /* noop */ }
    }
  };

  return (
    <nav
      aria-label="Sumário da apostila"
      className="not-prose mb-7 rounded-xl border border-border/70 bg-muted/30 overflow-hidden"
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between px-4 py-3.5 text-left hover:bg-muted/50 transition-colors"
        aria-expanded={open}
      >
        <span className="flex items-center gap-2 text-sm font-semibold text-foreground/90">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="text-primary">
            <line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/>
            <line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>
          </svg>
          Nesta apostila
          <span className="text-xs font-normal text-muted-foreground">· {items.length} seções</span>
        </span>
        <svg
          width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
          className={cn('text-muted-foreground transition-transform', open && 'rotate-180')}
          aria-hidden
        >
          <polyline points="6 9 12 15 18 9"/>
        </svg>
      </button>
      {open && (() => {
        // Agrupa subseções (nível 3+) sob a seção (nível 1-2) anterior.
        type TocItem = (typeof items)[number];
        const groups: Array<{ parent: TocItem; children: TocItem[] }> = [];
        for (const it of items) {
          if (it.level <= 2 || groups.length === 0) groups.push({ parent: it, children: [] });
          else groups[groups.length - 1].children.push(it);
        }
        const renderItem = (it: TocItem, child: boolean) => {
          const isActive = activeId === it.id;
          return (
            <a
              href={`#${it.id}`}
              onClick={(e) => handleClick(e, it.id)}
              aria-current={isActive ? 'location' : undefined}
              className={cn(
                'flex items-start gap-2 rounded-md px-2 py-1.5 text-[13px] leading-snug hover:bg-accent/60 hover:text-foreground transition-colors',
                child ? 'text-foreground/80' : 'font-semibold text-foreground',
                isActive && 'bg-primary/10 text-primary shadow-[inset_2px_0_0_hsl(var(--primary))]',
              )}
            >
              <span className="font-mono text-[10px] shrink-0 tabular-nums text-primary pt-0.5" aria-hidden>
                {it.number}
              </span>
              <span className="min-w-0 flex-1 whitespace-normal break-words">{it.text}</span>
            </a>
          );
        };
        return (
          <ol className="px-3 pb-3 pt-1 space-y-1 max-h-[min(65vh,560px)] overflow-y-auto overflow-x-hidden">
            {groups.map((g) => (
              <li key={g.parent.id}>
                {renderItem(g.parent, false)}
                {g.children.length > 0 && (
                  <ol className="ml-4 border-l border-border/60 pl-2 space-y-0.5">
                    {g.children.map((child) => (
                      <li key={child.id}>{renderItem(child, true)}</li>
                    ))}
                  </ol>
                )}
              </li>
            ))}
          </ol>
        );
      })()}
    </nav>
  );
}

interface Props {
  content: string;
  lessonTitle?: string;
  apostilaTitle?: string;
  /** Quando informado, destaca o heading correspondente (split-view do editor). */
  activeHeadingId?: string | null;
  /** Prefixo dos ids de seção (leitor contínuo: uma parte por render). */
  idPrefix?: string;
}

/**
 * Renderizador editorial da apostila com hierarquia tipográfica refinada,
 * blocos especiais (citação, callout, tabela, lista, código, mídia) e
 * ritmo de leitura confortável (~68ch, line-height 1.75).
 */
export function ApostilaContentRenderer({ content, activeHeadingId, lessonTitle, apostilaTitle, idPrefix }: Props) {
  const blocks = useMemo(() => {
    try {
      const parsed = parseBlocks(content);
      // O conteúdo costuma começar com um H1 que repete o título já exibido
      // no topo da página (aula ou apostila) — não mostrar duas vezes.
      const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/^(apostila|aula|capitulo|modulo)\s*[\u2014\u2013:\-]\s*/i, '')
        .replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
      const titles = [lessonTitle, apostilaTitle].filter(Boolean).map((t) => norm(t as string)).filter((t) => t.length >= 6);
      const firstHeadingIdx = parsed.findIndex((b) => b.type === 'heading');
      if (firstHeadingIdx >= 0 && firstHeadingIdx <= 2) {
        const h = norm((parsed[firstHeadingIdx] as { content: string }).content);
        if (h && titles.some((t) => h === t || h.includes(t) || t.includes(h))) {
          parsed.splice(firstHeadingIdx, 1);
        }
      }
      return parsed;
    } catch (err) {
      console.error('[ApostilaContentRenderer] parse error, falling back to plain text:', err);
      // Fallback: renderiza o conteúdo como parágrafos simples para evitar tela preta
      const paragraphs = (content || '').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
      return paragraphs.map((content) => ({ type: 'paragraph' as const, content }));
    }
  }, [content, lessonTitle, apostilaTitle]);

  // Identifica o índice do primeiro parágrafo "real" (para aplicar drop-cap)
  const firstParagraphIdx = useMemo(
    () => blocks.findIndex((b) => b.type === 'paragraph' && b.content.trim().length > 80),
    [blocks]
  );

  // Diagnóstico compartilhado do fluxo de renderização: as duas páginas de leitura
  // passam por este renderer. Se o conteúdo clonado trouxer <td>/<th> e a tabela
  // desaparecer, deixamos evidência objetiva no console em vez de falhar em silêncio.
  useEffect(() => {
    if (!hasHtmlTableMarkup(content)) return;

    const sourceCellCount = countHtmlTableCells(content);
    const htmlTableBlocks = blocks.filter((block) => block.type === 'html-table');
    const markdownTableBlocks = blocks.filter((block) => block.type === 'table');
    const parsedHtmlCellCount = htmlTableBlocks.reduce(
      (total, block) => total + countHtmlTableCells(block.type === 'html-table' ? block.html : ''),
      0,
    );

    if (htmlTableBlocks.length === 0 && markdownTableBlocks.length === 0) {
      console.warn('[ApostilaContentRenderer] Conteúdo contém markup de tabela, mas nenhum bloco de tabela foi criado.', {
        contentLength: content.length,
        sourceCellCount,
        preview: content.slice(0, 240),
      });
      return;
    }

    if (sourceCellCount > 0 && parsedHtmlCellCount === 0 && htmlTableBlocks.length > 0) {
      console.warn('[ApostilaContentRenderer] Bloco de tabela criado sem células após a normalização.', {
        contentLength: content.length,
        sourceCellCount,
        htmlTableBlocks: htmlTableBlocks.length,
        parsedHtmlCellCount,
      });
      return;
    }

    console.debug('[ApostilaContentRenderer] Tabela detectada e preparada para renderização.', {
      sourceCellCount,
      parsedHtmlCellCount,
      htmlTableBlocks: htmlTableBlocks.length,
      markdownTableBlocks: markdownTableBlocks.length,
    });
  }, [content, blocks]);

  /**
   * Constrói o sumário a partir dos headings, atribuindo ids únicos
   * (slug + sufixo numérico em caso de colisão) e numeração hierárquica
   * estilo 1 / 1.1 / 1.1.1 — alinhada ao padrão usado no TOC do leitor.
   */
  const { tocItems, headingIds, headingNumbers } = useMemo(() => {
    const used = new Map<string, number>();
    const counters = [0, 0, 0, 0, 0, 0];
    const items: Array<{ id: string; level: number; text: string; number: string }> = [];
    const ids: Record<number, string> = {};
    const numbers: Record<number, string> = {};

    blocks.forEach((b, idx) => {
      if (b.type !== 'heading') return;
      const text = headingPlainText(b.content).replace(/^\d+(?:\.\d+)*[.)]?\s+/, '');
      if (!shouldIncludeInToc(text)) return;
      // Normaliza nível para profundidade do TOC: H1/H2 → 1, H3 → 2, H4+ → 3
      const depth = b.level <= 2 ? 1 : b.level === 3 ? 2 : 3;
      counters[depth - 1] += 1;
      for (let k = depth; k < counters.length; k++) counters[k] = 0;
      const number = counters.slice(0, depth).join('.');

      const base = slugify(text);
      const n = (used.get(base) || 0) + 1;
      used.set(base, n);
      const slug = n === 1 ? base : `${base}-${n}`;
      const id = idPrefix ? `${idPrefix}-${slug}` : slug;

      ids[idx] = id;
      numbers[idx] = number;
      items.push({ id, level: b.level, text, number });
    });
    return { tocItems: items, headingIds: ids, headingNumbers: numbers };
  }, [blocks, idPrefix]);

  // Seção atual no índice: acompanha a rolagem quando ninguém controla de fora.
  const [spyHeadingId, setSpyHeadingId] = useState<string | null>(null);
  useEffect(() => {
    if (activeHeadingId || typeof IntersectionObserver === 'undefined' || tocItems.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setSpyHeadingId(entry.target.id);
        }
      },
      { rootMargin: '-15% 0px -75% 0px' },
    );
    for (const item of tocItems) {
      const el = document.getElementById(item.id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [activeHeadingId, tocItems]);
  const effectiveActiveId = activeHeadingId ?? spyHeadingId;

  const renderBlock = (b: Block, i: number) => {
        switch (b.type) {
          case 'code': return <CodeBlock key={i} lang={b.lang} code={b.code} />;
          case 'diagram': return <DiagramBlock key={i} code={b.code} />;
          case 'image': return (
            <ImageBlock
              key={i}
              alt={b.alt}
              url={b.url}
              width={b.width}
              align={b.align}
              float={b.float}
              marginX={b.marginX}
              marginY={b.marginY}
            />
          );
          case 'audio': return <AudioBlock key={i} label={b.label} url={b.url} />;
          case 'audio-quiz': return <AudioQuizBlock key={i} aulaId={b.aulaId} quizId={b.quizId} />;
          case 'callout': return <CalloutBlock key={i} kind={b.kind} title={b.title} content={b.content} />;
          case 'quote': return <QuoteBlock key={i} content={b.content} />;
          case 'list': return <ListBlock key={i} items={b.items} ordered={b.ordered} start={b.start} />;
          case 'table': return <TableBlock key={i} header={b.header} rows={b.rows} />;
          case 'html-table': return <HtmlTableBlock key={i} html={b.html} />;
          case 'heading': return <HeadingBlock key={i} level={b.level} content={b.content} id={headingIds[i]} number={headingNumbers[i]} active={!!effectiveActiveId && headingIds[i] === effectiveActiveId} />;
          case 'embed':
            return (
              <div key={i} className="my-5 aspect-video w-full overflow-hidden rounded-xl border border-border/70 bg-black">
                <iframe src={b.url} title="Vídeo da apostila" className="h-full w-full" loading="lazy" allow="accelerometer; autoplay; encrypted-media; picture-in-picture" allowFullScreen />
              </div>
            );
          case 'divider':
            return (
              <div key={i} className="my-9 flex items-center justify-center" aria-hidden>
                <span className="h-px w-24 bg-border" />
              </div>
            );
          case 'paragraph':
          default: {
            const isParagraph = b.type === 'paragraph';
            return (
              <div
                key={i}
                className="mb-4 last:mb-0 text-foreground/95 font-normal tracking-normal leading-[1.72]"
                dangerouslySetInnerHTML={renderInline(isParagraph ? b.content : '')}
              />
            );
          }
        }
  };

  // Resumo/Glossário: agrupa o título e tudo até o próximo título do mesmo
  // nível (ou superior) numa seção com destaque próprio, sem mudar o conteúdo.
  const renderUnits: React.ReactNode[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    const kind = b.type === 'heading' ? specialSectionKind(b.content) : null;
    if (b.type === 'heading' && kind) {
      const inner: React.ReactNode[] = [renderBlock(b, i)];
      let j = i + 1;
      while (j < blocks.length) {
        const next = blocks[j];
        if (next.type === 'heading' && next.level <= b.level) break;
        inner.push(renderBlock(next, j));
        j++;
      }
      renderUnits.push(
        <section
          key={`special-${i}`}
          data-section-kind={kind}
          aria-label={kind === 'resumo' ? 'Resumo' : 'Glossário'}
          className="apostila-special-section my-9 rounded-xl border border-border/70 border-l-4 border-l-primary/70 bg-muted/30 px-4 py-1 sm:px-6"
        >
          {inner}
        </section>,
      );
      i = j - 1;
      continue;
    }
    renderUnits.push(renderBlock(b, i));
  }

  return (
    <article className="apostila-prose max-w-[70ch] mx-auto w-full min-w-0 overflow-x-hidden text-[16px] sm:text-[17px] leading-[1.7] sm:leading-[1.75] tracking-normal text-foreground/95 break-words [overflow-wrap:anywhere]">
      <ApostilaTOC items={tocItems} activeId={effectiveActiveId} />
      {renderUnits}
    </article>
  );
}
