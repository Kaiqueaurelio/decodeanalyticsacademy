import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { Activity, BookOpen, CheckCircle2, PenLine, Users } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { supabase } from '@/integrations/supabase/client';
import {
  buildDailySeries, buildHeatmap, categoryDistribution, distinctUsersSince,
  rankByApostila, semesterDistribution,
} from '@/lib/admin-home-data';

/**
 * Home da Administração no espírito da referência "Admin Dashboard 2.0"
 * (cartões animados, gráficos coloridos, entrada em cascata), adaptada:
 * - só dado real do banco; sem registro = zero/estado vazio honesto;
 * - o globo do vídeo vira mapa de calor de atividade (dia × hora) e
 *   constelação de disciplinas — não temos localização de aluno e ela
 *   nunca é inventada;
 * - cores vivas sólidas da paleta, sem neon/glass; reduced motion respeitado.
 */

const PALETTE = ['#2563eb', '#7c3aed', '#059669', '#d97706', '#db2777', '#0891b2', '#65a30d', '#9333ea'];
const WEEKDAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

function useCountUp(target: number, animate: boolean): number {
  const [value, setValue] = useState(animate ? 0 : target);
  const raf = useRef<number>();
  useEffect(() => {
    if (!animate) { setValue(target); return; }
    const start = performance.now();
    const duration = 900;
    const tick = (now: number) => {
      const progress = Math.min((now - start) / duration, 1);
      setValue(Math.round(target * (1 - Math.pow(1 - progress, 3))));
      if (progress < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => { if (raf.current) cancelAnimationFrame(raf.current); };
  }, [target, animate]);
  return value;
}

function KpiCard({ label, value, sub, icon: Icon, color, animate, onClick }: {
  label: string; value: number; sub: string; icon: React.ElementType;
  color: string; animate: boolean; onClick?: () => void;
}) {
  const shown = useCountUp(value, animate);
  const inner = (
    <>
      <div className="flex items-center justify-between">
        <span className="text-[13px] font-medium leading-tight text-muted-foreground">{label}</span>
        <span className="flex h-9 w-9 items-center justify-center rounded-lg" style={{ backgroundColor: `${color}1f`, color }}>
          <Icon className="h-5 w-5" aria-hidden />
        </span>
      </div>
      <div className="mt-2 text-3xl font-black tabular-nums tracking-tight">{shown.toLocaleString('pt-BR')}</div>
      <p className="mt-1 text-xs text-muted-foreground">{sub}</p>
      <div className="mt-3 h-1 rounded-full" style={{ backgroundColor: color }} aria-hidden />
    </>
  );
  const className = 'w-full rounded-xl border border-border bg-card p-4 text-left shadow-sm';
  return onClick ? (
    <button type="button" onClick={onClick} className={`${className} transition hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`}>
      {inner}
    </button>
  ) : <div className={className}>{inner}</div>;
}

interface HomeData {
  totalUsers: number;
  active7: number;
  totalApostilas: number;
  publishedApostilas: number;
  completions30: number;
  answers30: number;
  series: ReturnType<typeof buildDailySeries>;
  heatmap: number[][];
  mostOpened: ReturnType<typeof rankByApostila>;
  categories: ReturnType<typeof categoryDistribution>;
  semesters: ReturnType<typeof semesterDistribution>;
}

export const AdminHomePanel: React.FC<{ onNavigate: (tab: string) => void }> = ({ onNavigate }) => {
  const reduceMotion = useReducedMotion();
  const [data, setData] = useState<HomeData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const since30 = new Date(Date.now() - 30 * 86400000).toISOString();
        const [users, profiles30, apostilas, views, completions, answers] = await Promise.all([
          supabase.from('profiles').select('id', { count: 'exact', head: true }),
          supabase.from('profiles').select('created_at').gte('created_at', since30).limit(5000),
          supabase.from('apostilas').select('id, title, category, semester, published').limit(1000),
          supabase.from('apostila_views').select('apostila_id, user_id, viewed_at').gte('viewed_at', since30).limit(5000),
          supabase.from('apostila_completions').select('completed_at').gte('completed_at', since30).limit(5000),
          supabase.from('answers').select('id', { count: 'exact', head: true }).gte('created_at', since30),
        ]);
        const firstError = [users, profiles30, apostilas, views, completions, answers].find((r) => r.error)?.error;
        if (firstError) throw firstError;
        if (cancelled) return;
        const titles = new Map((apostilas.data || []).map((a) => [a.id, a.title]));
        setData({
          totalUsers: users.count ?? 0,
          active7: distinctUsersSince(views.data || [], Date.now() - 7 * 86400000),
          totalApostilas: (apostilas.data || []).length,
          publishedApostilas: (apostilas.data || []).filter((a) => a.published).length,
          completions30: (completions.data || []).length,
          answers30: answers.count ?? 0,
          series: buildDailySeries(
            (profiles30.data || []).map((p) => p.created_at),
            (views.data || []).map((v) => v.viewed_at),
            (completions.data || []).map((c) => c.completed_at),
          ),
          heatmap: buildHeatmap((views.data || []).map((v) => v.viewed_at)),
          mostOpened: rankByApostila(views.data || [], titles),
          categories: categoryDistribution(apostilas.data || []),
          semesters: semesterDistribution(apostilas.data || []),
        });
      } catch (err) {
        console.error('[AdminHomePanel]', err);
        if (!cancelled) setError('Não foi possível carregar os indicadores agora. As pendências e ações abaixo continuam disponíveis.');
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const heatMax = useMemo(
    () => (data ? Math.max(1, ...data.heatmap.flat()) : 1),
    [data],
  );
  const seriesTotal = useMemo(
    () => (data ? data.series.reduce((s, d) => s + d.cadastros + d.aberturas + d.conclusoes, 0) : 0),
    [data],
  );

  if (error) {
    return <p role="alert" className="mx-2 rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">{error}</p>;
  }
  if (!data) {
    return (
      <div className="space-y-4 px-2" role="status" aria-label="Carregando indicadores">
        <div className="grid grid-cols-1 gap-4 min-[400px]:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-32 w-full" />)}
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const cascade = (index: number) => reduceMotion
    ? {}
    : {
        initial: { opacity: 0, y: 16 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.45, delay: index * 0.08, ease: 'easeOut' as const },
      };

  const kpis = [
    { label: 'Alunos cadastrados', value: data.totalUsers, sub: `${data.active7} abriram apostila nos últimos 7 dias`, icon: Users, color: PALETTE[0], tab: 'users' },
    { label: 'Apostilas', value: data.totalApostilas, sub: `${data.publishedApostilas} publicadas para os alunos`, icon: BookOpen, color: PALETTE[1], tab: 'cc-apostilas' },
    { label: 'Conclusões (30 dias)', value: data.completions30, sub: 'Apostilas concluídas no período', icon: CheckCircle2, color: PALETTE[2], tab: 'relatorio' },
    { label: 'Exercícios respondidos (30 dias)', value: data.answers30, sub: 'Respostas registradas no período', icon: PenLine, color: PALETTE[3], tab: 'exercises' },
  ];

  return (
    <section aria-label="Indicadores da plataforma" className="space-y-4 px-2">
      <div className="grid grid-cols-1 gap-4 min-[400px]:grid-cols-2 lg:grid-cols-4">
        {kpis.map((kpi, i) => (
          <motion.div key={kpi.label} {...cascade(i)}>
            <KpiCard {...kpi} animate={!reduceMotion} onClick={() => onNavigate(kpi.tab)} />
          </motion.div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <motion.div {...cascade(4)} className="xl:col-span-2">
          <Card className="h-full">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Activity className="h-4 w-4 text-primary" aria-hidden /> Movimento dos últimos 30 dias
              </CardTitle>
              <p className="text-xs text-muted-foreground">Cadastros, aberturas de apostila e conclusões por dia, dos registros do app.</p>
            </CardHeader>
            <CardContent>
              {seriesTotal === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">Nenhum movimento registrado nos últimos 30 dias ainda.</p>
              ) : (
                <div className="h-64 w-full" role="img" aria-label="Gráfico de cadastros, aberturas e conclusões por dia nos últimos 30 dias">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data.series} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                      <XAxis dataKey="dia" tick={{ fontSize: 11 }} interval={4} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Area type="monotone" dataKey="aberturas" name="Aberturas" stroke={PALETTE[0]} fill={PALETTE[0]} fillOpacity={0.18} strokeWidth={2} isAnimationActive={!reduceMotion} />
                      <Area type="monotone" dataKey="cadastros" name="Cadastros" stroke={PALETTE[4]} fill={PALETTE[4]} fillOpacity={0.18} strokeWidth={2} isAnimationActive={!reduceMotion} />
                      <Area type="monotone" dataKey="conclusoes" name="Conclusões" stroke={PALETTE[2]} fill={PALETTE[2]} fillOpacity={0.18} strokeWidth={2} isAnimationActive={!reduceMotion} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>

        <motion.div {...cascade(5)}>
          <Card className="h-full">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Apostilas por semestre</CardTitle>
              <p className="text-xs text-muted-foreground">Distribuição real do acervo.</p>
            </CardHeader>
            <CardContent>
              {data.semesters.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">Nenhuma apostila cadastrada ainda.</p>
              ) : (
                <div className="h-64 w-full" role="img" aria-label="Gráfico de apostilas por semestre">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={data.semesters} dataKey="value" nameKey="name" innerRadius="52%" outerRadius="82%" paddingAngle={2} isAnimationActive={!reduceMotion}>
                        {data.semesters.map((slice, i) => (
                          <Cell key={slice.name} fill={PALETTE[i % PALETTE.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <motion.div {...cascade(6)}>
          <Card className="h-full">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Quando os alunos estudam</CardTitle>
              <p className="text-xs text-muted-foreground">
                Aberturas de apostila por dia da semana e hora (30 dias). Sem dado de localização — o mapa aqui é de horário, não de lugar.
              </p>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto pb-1">
                <div className="min-w-[420px]" role="img" aria-label="Mapa de calor de aberturas por dia da semana e hora">
                  {data.heatmap.map((row, day) => (
                    <div key={WEEKDAYS[day]} className="flex items-center gap-1">
                      <span className="w-8 shrink-0 text-[11px] font-semibold text-muted-foreground">{WEEKDAYS[day]}</span>
                      {row.map((count, hour) => (
                        <span
                          key={hour}
                          title={`${WEEKDAYS[day]} às ${hour}h: ${count} abertura(s)`}
                          className="h-5 flex-1 rounded-[3px]"
                          style={{
                            backgroundColor: count === 0
                              ? 'hsl(var(--muted))'
                              : `rgba(37, 99, 235, ${0.18 + 0.82 * (count / heatMax)})`,
                          }}
                        />
                      ))}
                    </div>
                  ))}
                  <div className="mt-1 flex gap-1 pl-9 text-[10px] text-muted-foreground" aria-hidden>
                    {[0, 6, 12, 18, 23].map((h) => (
                      <span key={h} className="flex-1" style={{ marginLeft: h === 0 ? 0 : undefined }}>{h}h</span>
                    ))}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div {...cascade(7)}>
          <Card className="h-full">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Disciplinas do acervo</CardTitle>
              <p className="text-xs text-muted-foreground">Cada esfera é uma disciplina; o tamanho é o número real de apostilas.</p>
            </CardHeader>
            <CardContent>
              {data.categories.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">Nenhuma disciplina cadastrada ainda.</p>
              ) : (
                <ul className="flex flex-wrap items-end gap-3" aria-label="Apostilas por disciplina">
                  {data.categories.map((cat, i) => {
                    const size = 44 + Math.min(cat.value, 20) * 2.2;
                    return (
                      <li key={cat.name} className="flex flex-col items-center gap-1 text-center">
                        <span
                          className="flex items-center justify-center rounded-full font-black text-white"
                          style={{ width: size, height: size, backgroundColor: PALETTE[i % PALETTE.length] }}
                          aria-hidden
                        >
                          {cat.value}
                        </span>
                        <span className="max-w-[110px] text-[11px] leading-tight text-muted-foreground">{cat.name}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </motion.div>

        <motion.div {...cascade(8)}>
          <Card className="h-full">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Mais abertas (30 dias)</CardTitle>
              <p className="text-xs text-muted-foreground">Aberturas reais registradas no período.</p>
            </CardHeader>
            <CardContent>
              {data.mostOpened.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">Nenhuma abertura registrada nos últimos 30 dias.</p>
              ) : (
                <div className="h-56 w-full" role="img" aria-label="Gráfico das apostilas mais abertas">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.mostOpened} layout="vertical" margin={{ top: 0, right: 12, left: 8, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                      <YAxis type="category" dataKey="title" width={110} tick={{ fontSize: 11 }} tickFormatter={(t: string) => (t.length > 18 ? `${t.slice(0, 18)}…` : t)} />
                      <Tooltip formatter={(value: number) => [`${value} abertura(s)`, 'Aberturas']} />
                      <Bar dataKey="count" radius={[0, 6, 6, 0]} isAnimationActive={!reduceMotion}>
                        {data.mostOpened.map((item, i) => (
                          <Cell key={item.id} fill={PALETTE[i % PALETTE.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </section>
  );
};
