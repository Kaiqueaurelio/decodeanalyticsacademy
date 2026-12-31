import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Guardas das melhorias de Ano Novo (31/12/2026): participação real,
// ranking só de quem entrou, nada simulado, push nunca ativado
// sozinho, depoimento só com escrita do aluno + aprovação.
const migration = readFileSync(
  "supabase/migrations/20261231210000_desafio_janeiro.sql",
  "utf8",
);
const challengeCard = readFileSync("src/components/dashboard/DesafioJaneiroCard.tsx", "utf8");
const startHere = readFileSync("src/components/dashboard/StartHereCard.tsx", "utf8");
const communityPage = readFileSync("src/pages/CommunityPage.tsx", "utf8");
const dashboardPage = readFileSync("src/pages/DashboardPage.tsx", "utf8");
const inviteCard = readFileSync("src/components/dashboard/TestimonialInviteCard.tsx", "utf8");
const comebackCard = readFileSync("src/components/ConviteVoltaCard.tsx", "utf8");

describe("Desafio de janeiro — servidor", () => {
  it("participação real com RLS só da própria linha", () => {
    expect(migration).toContain("create table if not exists public.challenge_participants");
    expect(migration).toContain("enable row level security");
    expect(migration).toContain("unique (user_id, edition)");
    expect(migration).toContain("daily_goal_minutes in (10, 20, 30, 45)");
    expect(migration).toContain("revoke all on table public.challenge_participants from anon");
  });

  it("inscrição só na edição vigente, fora da janela o banco recusa", () => {
    expect(migration).toContain("Aluno entra no desafio vigente");
    expect(migration).toContain("America/Sao_Paulo");
    expect(migration).toContain("sem-edicao-aberta");
  });

  it("ranking só de participantes, com dado real da janela", () => {
    expect(migration).toContain("get_challenge_ranking");
    expect(migration).toContain("from public.challenge_participants p");
    expect(migration).toContain("public.study_history");
    expect(migration).toContain("public.xp_award_events");
    expect(migration).toContain("security definer");
    expect(migration).toContain(
      "revoke all on function public.get_challenge_ranking(text, integer) from public, anon",
    );
  });
});

describe("Desafio de janeiro — tela", () => {
  it("entra, ajusta meta e sai pela própria participação", () => {
    expect(challengeCard).toContain("from('challenge_participants')");
    expect(challengeCard).toContain("Entrar no desafio");
    expect(challengeCard).toContain("Confirmar saída");
    expect(challengeCard).toContain("get_challenge_ranking");
  });

  it("vazio e ativação pendente são honestos, sem aluno inventado", () => {
    expect(challengeCard).toContain("Ninguém entrou ainda");
    expect(challengeCard).toContain("está sendo ativado no servidor");
    expect(challengeCard).toContain("Ranking só de quem entrou");
  });

  it("push nunca é ativado pelo desafio, só lido o opt-in existente", () => {
    expect(challengeCard).toContain("isPushEnabled()");
    expect(challengeCard).not.toContain("enablePushNotifications");
    expect(challengeCard).toContain("aqui nada é ligado sozinho");
  });

  it("Ella acompanha dentro do app com a companheira existente", () => {
    expect(challengeCard).toContain("getEllaAvatarUrl()");
    expect(challengeCard).toContain("challengeEllaMessage");
  });
});

describe("Primeira semana guiada", () => {
  it("7 dias com disciplinas reais do semestre e escolha no cartão", () => {
    expect(startHere).toContain("sua primeira semana");
    expect(startHere).toContain("firstWeekPlan");
    expect(startHere).toContain("Seu semestre:");
    expect(dashboardPage).toContain("profileSemester={profile?.semester ?? null}");
  });

  it("passo feito vem do uso real (simulado e comunidade consultados)", () => {
    expect(startHere).toContain("from('weekly_simulados')");
    expect(startHere).toContain("from('community_posts')");
    expect(startHere).toContain("from('community_replies')");
  });

  it("mantém as regras antigas: dispensável e sem incomodar veterano", () => {
    expect(startHere).toContain("decode_start_here_dismissed");
    expect(startHere).toContain("decode_start_here_started");
  });
});

describe("Comunidade viva", () => {
  it("desafio com ranking real e convite de volta na Comunidade", () => {
    expect(communityPage).toContain('<DesafioJaneiroCard variant="comunidade" />');
    expect(communityPage).toContain("<ConviteVoltaCard");
    expect(communityPage).toContain("Pergunta da semana da Ella");
  });

  it("convite de volta só com ausência real e ação real, dispensável", () => {
    expect(comebackCard).toContain("comebackState(data?.date)");
    expect(comebackCard).toContain("Dispensar convite por hoje");
    expect(comebackCard).not.toContain("community_posts");
  });
});

describe("Depoimento real", () => {
  it("convite só após marco, dispensável e sem nagging", () => {
    expect(inviteCard).toContain("testimonialMilestone");
    expect(inviteCard).toContain("Agora não");
    expect(inviteCard).toContain("Não mostrar este convite de novo");
    expect(inviteCard).toContain("from('testimonials')");
  });

  it("usa o fluxo existente com aprovação, sem inventar relato", () => {
    expect(inviteCard).toContain("<TestimonialDialog");
    expect(inviteCard).toContain("nada sai em seu nome sem");
    expect(dashboardPage).toContain("<TestimonialInviteCard");
  });
});
