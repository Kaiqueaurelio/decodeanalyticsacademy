import { AlertTriangle, ClipboardCheck, FileQuestion, GraduationCap, ImageOff } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { findGabaritoSubject, gabaritoQuestionFlags, type GabaritoQuestionFlag } from '@/data/gabaritos';

type Props = {
  subject: string;
};

const FLAG_LABEL: Record<Exclude<GabaritoQuestionFlag, 'sem-letra'>, string> = {
  'sem-enunciado': 'Sem enunciado',
  'depende-imagem': 'Depende de imagem',
  'conferir-ava': 'Conferir no AVA',
};

/** Aviso honesto por questão: sinaliza a lacuna sem inventar letra/enunciado/imagem. */
function questionWarning(flags: GabaritoQuestionFlag[]): string | null {
  if (flags.includes('sem-letra')) {
    return 'Questão dependente de imagem/enunciado não preservado na fonte: a letra não foi inventada — confira no AVA atual.';
  }
  const parts: string[] = [];
  if (flags.includes('sem-enunciado')) {
    parts.push('enunciado não preservado na fonte (letra e resposta são as registradas)');
  }
  if (flags.includes('depende-imagem')) {
    parts.push('a questão depende de imagem não exibida aqui');
  }
  if (!parts.length && flags.includes('conferir-ava')) {
    return 'Confira esta questão no AVA atual antes de marcar (ver nota da unidade abaixo).';
  }
  if (!parts.length) return null;
  const joined = parts.join(' e ');
  return `${joined.charAt(0).toUpperCase()}${joined.slice(1)} — confira no AVA atual antes de marcar.`;
}

export function GabaritoSection({ subject }: Props) {
  const gabarito = findGabaritoSubject(subject);
  if (!gabarito) return null;

  return (
    <section id="gabaritos-unidades" className="space-y-4 scroll-mt-6" aria-labelledby="gabaritos-title">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between px-2">
        <div>
          <div className="flex items-center gap-2 text-primary mb-1">
            <ClipboardCheck className="h-4 w-4" />
            <span className="text-[10px] font-black uppercase tracking-[0.2em]">Material de revisão</span>
          </div>
          <h2 id="gabaritos-title" className="text-lg font-black tracking-tight">Gabaritos dos questionários</h2>
          <p className="text-xs text-muted-foreground mt-1">{gabarito.name} · {gabarito.code}</p>
        </div>
        <Badge variant="secondary" className="w-fit gap-1 text-[10px]">
          <GraduationCap className="h-3 w-3" /> Unidades I e II
        </Badge>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {gabarito.units.map((unit) => (
          <Card key={unit.title} className="overflow-hidden border-border/50 bg-card/95">
            <details open className="group">
              <summary className="cursor-pointer list-none px-4 py-3 border-b border-border/40 bg-muted/20 hover:bg-muted/30 transition-colors">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold">{unit.title}</h3>
                    <p className="text-[11px] text-muted-foreground mt-1 font-mono leading-relaxed">{unit.summary}</p>
                  </div>
                  <span className="text-muted-foreground text-xs transition-transform group-open:rotate-180" aria-hidden="true">⌄</span>
                </div>
              </summary>

              <div className="p-4 space-y-3">
                <div className="grid grid-cols-1 gap-2 xl:grid-cols-2">
                  {unit.questions.map((item) => {
                    const flags = gabaritoQuestionFlags(item, unit.notes);
                    const warning = questionWarning(flags);
                    const extraFlags = flags.filter(
                      (flag): flag is Exclude<GabaritoQuestionFlag, 'sem-letra'> => flag !== 'sem-letra',
                    );
                    return (
                    <div key={`${unit.title}-${item.question}`} className="rounded-lg border border-border/40 bg-background/50 p-3">
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Questão {item.question}</span>
                        <Badge className="h-6 min-w-7 justify-center font-black" variant={item.answer === '—' ? 'outline' : 'default'}>
                          {item.answer === '—' ? 'Sem letra' : item.answer}
                        </Badge>
                      </div>
                      {extraFlags.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mb-2">
                          {extraFlags.map((flag) => (
                            <Badge
                              key={flag}
                              variant="outline"
                              className="gap-1 border-amber-500/40 bg-amber-500/10 text-[10px] normal-case tracking-normal text-amber-900 dark:text-amber-200"
                            >
                              {flag === 'depende-imagem'
                                ? <ImageOff className="h-3 w-3" aria-hidden="true" />
                                : flag === 'sem-enunciado'
                                  ? <FileQuestion className="h-3 w-3" aria-hidden="true" />
                                  : <AlertTriangle className="h-3 w-3" aria-hidden="true" />}
                              {FLAG_LABEL[flag]}
                            </Badge>
                          ))}
                        </div>
                      )}
                      {item.prompt && (
                        <p className="text-[11px] leading-relaxed text-muted-foreground mb-2">{item.prompt}</p>
                      )}
                      {item.response && <p className="text-xs leading-relaxed text-foreground/80">{item.response}</p>}
                      {warning && (
                        <p className="mt-2 flex items-start gap-1.5 rounded-md border border-amber-500/25 bg-amber-500/5 px-2 py-1.5 text-[11px] leading-relaxed text-amber-900 dark:text-amber-200">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-px" aria-hidden="true" />
                          <span>{warning}</span>
                        </p>
                      )}
                    </div>
                    );
                  })}
                </div>


                {unit.notes?.map((note) => (
                  <div key={note} className="flex items-start gap-2 rounded-lg border border-amber-500/25 bg-amber-500/5 p-3 text-xs text-amber-900 dark:text-amber-200">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <p className="leading-relaxed">{note}</p>
                  </div>
                ))}
              </div>
            </details>
          </Card>
        ))}
      </div>
    </section>
  );
}
