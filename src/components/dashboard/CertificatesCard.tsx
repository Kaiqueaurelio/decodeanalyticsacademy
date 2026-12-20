import { Award, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { certificateEligible } from '@/lib/study-increments';
import { certificateShareText } from '@/lib/gamificacao';
import { ShareAchievementButton } from './ShareAchievementButton';

type Props = {
  studentName?: string | null;
  apostilas: Array<{ id: string; category?: string | null }>;
  readingProgress: Record<string, { status: string } | undefined>;
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
}

/** Certificado por disciplina concluída de verdade (todas as apostilas lidas). */
export function CertificatesCard({ studentName, apostilas, readingProgress }: Props) {
  const byCategory = new Map<string, string[]>();
  for (const apostila of apostilas) {
    const category = apostila.category?.trim() || 'Geral';
    byCategory.set(category, [...(byCategory.get(category) || []), apostila.id]);
  }
  const earned = [...byCategory.entries()]
    .filter(([, ids]) => certificateEligible(ids.map((id) => readingProgress[id]?.status)))
    .map(([category, ids]) => ({ category, total: ids.length }));

  if (earned.length === 0) return null;

  const download = (category: string, total: number) => {
    const name = escapeHtml(studentName?.trim() || 'Aluno(a)');
    const date = new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
    const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Certificado — ${escapeHtml(category)}</title><style>body{font-family:Georgia,serif;background:#f7f5f0;display:grid;place-items:center;min-height:100vh;margin:0}.cert{background:#fff;border:2px solid #2f4f4f;padding:64px 72px;text-align:center;max-width:760px}h1{font-size:34px;margin:0 0 8px}.name{font-size:28px;margin:28px 0 8px}p{color:#444;line-height:1.6}</style></head><body><div class="cert"><p>DECODE ANALYTICS ACADEMY</p><h1>Certificado de conclusão</h1><p>Certificamos que</p><div class="name">${name}</div><p>concluiu as ${total} apostilas da disciplina <strong>${escapeHtml(category)}</strong> na Decode Analytics Academy.</p><p>${date}</p></div></body></html>`;
    const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `certificado-${category.toLowerCase().replace(/\s+/g, '-')}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="rounded-xl border border-border bg-card p-4" aria-label="Seus certificados">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <Award className="h-4 w-4 text-primary" /> Seus certificados
      </h2>
      <div className="mt-3 space-y-2">
        {earned.map(({ category, total }) => (
          <div key={category} className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm">{category} <span className="text-muted-foreground">· {total} apostilas concluídas</span></p>
            <div className="flex gap-2">
              <ShareAchievementButton
                initialText={certificateShareText(category, total)}
                label={`Compartilhar certificado de ${category}`}
              />
              <Button size="sm" variant="outline" onClick={() => download(category, total)}>
                <Download className="mr-1 h-3.5 w-3.5" /> Baixar
              </Button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
