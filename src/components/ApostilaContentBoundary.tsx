import { Component, ReactNode, Suspense, lazy } from 'react';
import { AlertTriangle } from 'lucide-react';

// Lazy import — se o chunk falhar, o ErrorBoundary captura
const LazyRenderer = lazy(() =>
  import('@/components/ApostilaContentRenderer')
    .then((m) => ({
      default: m.ApostilaContentRenderer,
    }))
    .catch((error) => {
      console.error('[ApostilaContentBoundary] Falha ao carregar o renderer da apostila.', error);
      throw error;
    })
);

interface Props {
  content: string;
  lessonTitle?: string;
  apostilaTitle?: string;
  idPrefix?: string;
}

interface State {
  hasError: boolean;
}

/**
 * Renderiza o conteúdo da apostila como parágrafos simples, sem formatação rica.
 * Usado como fallback quando o módulo principal de renderização falha
 * (ex.: chunk não carregado após deploy, erro de parsing, etc.) — evita tela preta.
 */
function SimpleFallback({ content }: { content: string }) {
  const paragraphs = (content || '')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  const tableCellCount = (content.match(/<(?:td|th)\b/gi) || []).length;
  const hasTableMarkup = /<(?:table|thead|tbody|tr|th|td)\b/i.test(content);

  return (
    <article className="apostila-prose max-w-[68ch] mx-auto w-full min-w-0 px-1 sm:px-0 text-[15.5px] sm:text-[16px] leading-[1.7] text-foreground/95">
      <div className="mb-6 flex items-start gap-2 rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-primary" />
        <span>
          Modo de leitura simplificado ativo. A formatação rica não pôde ser carregada,
          mas o conteúdo está disponível abaixo.
        </span>
      </div>
      {hasTableMarkup && (
        <div
          className="mb-6 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-foreground/80"
          role="status"
          data-apostila-table-fallback="true"
        >
          A apostila contém uma tabela ({tableCellCount} célula{tableCellCount === 1 ? '' : 's'}),
          mas o renderizador de tabelas não foi carregado. O conteúdo textual foi preservado
          para diagnóstico.
        </div>
      )}
      {paragraphs.map((p, i) => (
        <p key={i} className="mb-6 last:mb-0 text-foreground/85 whitespace-pre-wrap">
          {p}
        </p>
      ))}
    </article>
  );
}

/**
 * Skeleton enquanto o chunk do renderer rico baixa. Antes o fallback do
 * Suspense era o SimpleFallback: toda abertura piscava "modo de leitura
 * simplificado" com markdown cru até o chunk chegar. O aviso honesto
 * continua existindo — mas só quando o render rico falha de verdade
 * (ErrorBoundary abaixo), não durante o carregamento normal.
 */
function ReaderSkeleton() {
  const bars = ['w-2/5', 'w-full', 'w-11/12', 'w-full', 'w-4/5', 'w-full', 'w-3/5'];
  return (
    <div
      className="mx-auto w-full min-w-0 max-w-[68ch] px-1 sm:px-0"
      role="status"
      aria-busy="true"
      aria-label="Carregando conteúdo da apostila"
      data-apostila-reader-skeleton="true"
    >
      <span className="sr-only">Carregando conteúdo da apostila…</span>
      <div aria-hidden="true" className="space-y-3">
        {bars.map((width, i) => (
          <div
            key={i}
            className={`h-4 max-w-full rounded-md bg-muted motion-safe:animate-pulse ${width} ${
              i === 0 ? 'mb-6 h-7' : ''
            } ${i === 4 ? 'mt-8' : ''}`}
          />
        ))}
      </div>
    </div>
  );
}

class ApostilaErrorBoundary extends Component<Props & { children: ReactNode }, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    const tableCellCount = (this.props.content.match(/<(?:td|th)\b/gi) || []).length;
    console.error('[ApostilaContentBoundary] render failed:', {
      error,
      contentLength: this.props.content.length,
      tableCellCount,
      hasTableMarkup: /<(?:table|thead|tbody|tr|th|td)\b/i.test(this.props.content),
    });
  }

  render() {
    if (this.state.hasError) {
      return <SimpleFallback content={this.props.content} />;
    }
    return this.props.children;
  }
}

/**
 * Wrapper resiliente do renderer da apostila:
 * - Suspense com skeleton para o lazy load do módulo (sem flash de
 *   markdown cru nem aviso de "modo simplificado" no carregamento normal)
 * - ErrorBoundary para qualquer erro de runtime / chunk não carregado
 * - Fallback de texto simples, com aviso honesto, só em falha real
 */
export function ApostilaContentBoundary({ content, lessonTitle, apostilaTitle, idPrefix }: Props) {
  return (
    <ApostilaErrorBoundary content={content}>
      <Suspense fallback={<ReaderSkeleton />}>
        <LazyRenderer content={content} lessonTitle={lessonTitle} apostilaTitle={apostilaTitle} idPrefix={idPrefix} />
      </Suspense>
    </ApostilaErrorBoundary>
  );
}
