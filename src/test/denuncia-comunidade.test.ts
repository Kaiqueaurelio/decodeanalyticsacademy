import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(path, 'utf8');

// Denúncia da Comunidade de verdade (21/12/2026): nada de toast de sucesso
// sem gravar. A tabela nasce em migration idempotente, com RLS fechada:
// aluno insere só a própria denúncia e só a Administração lê/atualiza.
describe('denúncia da comunidade: grava de verdade, sem simulação', () => {
  const migrationName = '20261221213000_denuncias_comunidade.sql';
  const migration = read(`supabase/migrations/${migrationName}`);
  const community = read('src/pages/CommunityPage.tsx');
  const panel = read('src/components/admin/CommunityReportsPanel.tsx');

  it('migration é única no timestamp e idempotente', () => {
    const names = readdirSync('supabase/migrations').filter(name => name.endsWith('.sql'));
    const timestamps = names.map(name => name.split('_')[0]);
    expect(new Set(timestamps).size).toBe(timestamps.length);
    expect(names).toContain(migrationName);
    expect(migration).toContain('create table if not exists public.community_post_reports');
    expect(migration).toContain('create unique index if not exists');
    expect(migration).toContain('drop policy if exists');
  });

  it('tabela tem post, denunciante, motivo opcional, status e data', () => {
    expect(migration).toContain('post_id uuid not null references public.community_posts(id) on delete cascade');
    expect(migration).toContain('reporter_id uuid not null');
    expect(migration).toMatch(/reason text check/);
    expect(migration).toContain("status text not null default 'pending'");
    expect(migration).toContain("check (status in ('pending', 'reviewed', 'dismissed'))");
    expect(migration).toContain('created_at timestamptz not null default now()');
    // Uma denúncia por aluno em cada publicação.
    expect(migration).toContain('on public.community_post_reports (post_id, reporter_id)');
  });

  it('RLS ligada, sem anon: aluno insere a própria, só admin lê e atualiza', () => {
    expect(migration).toContain('alter table public.community_post_reports enable row level security');
    expect(migration).toContain('revoke all on table public.community_post_reports from public, anon');
    expect(migration).not.toMatch(/to anon/);
    expect(migration).toContain('for insert');
    expect(migration).toContain('reporter_id = auth.uid()');
    expect(migration).toContain("status = 'pending'");
    expect(migration).toContain('for select');
    expect(migration).toContain('for update');
    expect(migration.match(/has_role\(auth\.uid\(\), 'admin'\)/g)?.length).toBeGreaterThanOrEqual(3);
    expect(migration).not.toMatch(/for delete\s+to authenticated/);
  });

  it('Denunciar grava antes de anunciar sucesso e trata já denunciado', () => {
    expect(community).toContain("supabase.from('community_post_reports' as any).insert({");
    expect(community).toContain('reporter_id: user.id');
    // Sucesso só depois do insert confirmado (sem erro).
    const insertAt = community.indexOf("from('community_post_reports'");
    const successAt = community.indexOf("toast.success('Denúncia enviada à moderação')");
    expect(insertAt).toBeGreaterThan(-1);
    expect(successAt).toBeGreaterThan(insertAt);
    expect(community).toContain("if ((error as any).code === '23505')");
    expect(community).toContain('Você já denunciou esta publicação');
    expect(community).toContain('Não foi possível enviar a denúncia agora. Toque em Denunciar para tentar novamente.');
    expect(community).toContain("label: reported ? 'Denúncia enviada'");
    // O toast simulado antigo (sucesso direto no clique) não volta.
    expect(community).not.toContain("onSelect: () => toast.success('Denúncia enviada à moderação')");
  });

  it('Administração lista pendentes e grava a decisão, sem vazio falso', () => {
    expect(panel).toContain("from('community_post_reports' as any)");
    expect(panel).toContain(".eq('status', 'pending')");
    expect(panel).toContain('Nenhuma denúncia pendente.');
    expect(panel).toContain('Não foi possível carregar as denúncias agora.');
    expect(panel).toContain('Tentar novamente');
    expect(panel).toContain("decide(report, 'reviewed')");
    expect(panel).toContain("decide(report, 'dismissed')");
    const admin = read('src/pages/AdminPage.tsx');
    expect(admin).toContain("tab === 'community-reports'");
    expect(admin).toContain('<CommunityReportsPanel />');
    const nav = read('src/config/adminNav.ts');
    expect(nav).toContain("id: 'community-reports', label: 'Denúncias da Comunidade'");
  });
});
