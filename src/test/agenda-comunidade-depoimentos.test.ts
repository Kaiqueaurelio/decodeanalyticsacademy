import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Guards da frente Agenda + Comunidade + Depoimentos (21/12/2026):
// nada inventado, vazio honesto, erro nunca disfarcado de vazio.
const eventsPage = readFileSync("src/pages/EventsPage.tsx", "utf8");
const communityPage = readFileSync("src/pages/CommunityPage.tsx", "utf8");
const testimonials = readFileSync("src/components/TestimonialsSection.tsx", "utf8");

describe("Agenda (/eventos)", () => {
  it("esconde evento de hoje com horario ja passado", () => {
    expect(eventsPage).toContain("isUpcomingEvent(e.event_date, e.event_time)");
  });

  it("simulado vem da janela rolante real de 7 dias, igual ao dashboard", () => {
    expect(eventsPage).toContain("from('weekly_simulados')");
    expect(eventsPage).toContain("weekAgo.setDate(weekAgo.getDate() - 7)");
    expect(eventsPage).toContain("item.dateLabel || agendaDayLabel(item.date)");
  });

  it("vazio de eventos oferece proxima acao real", () => {
    expect(eventsPage).toContain("Nenhum evento ou prazo cadastrado");
    expect(eventsPage).toContain("navigate('/flashcards')");
    expect(eventsPage).toContain("navigate('/simulado')");
    expect(eventsPage).toContain("navigate('/exercicios')");
  });
});

describe("Comunidade", () => {
  it("erro ao carregar posts nao vira canal vazio", () => {
    expect(communityPage).toContain("postsError");
    expect(communityPage).toContain("Isso não quer dizer que o canal esteja vazio");
  });

  it("vazio por canal usa o convite do slug real e so preenche o compositor", () => {
    expect(communityPage).toContain("communityChannelEmptyState(activeChannel.slug)");
    expect(communityPage).toContain("fillComposer(starter)");
    // Rascunho existente nunca e apagado pelos convites.
    expect(communityPage).toContain("Seu texto foi mantido");
  });

  it("botoes acessiveis: canal, curtir e respostas", () => {
    expect(communityPage).toContain("aria-pressed={activeChannel?.id === ch.id}");
    expect(communityPage).toContain("aria-pressed={!!post.user_liked}");
    expect(communityPage).toContain("aria-expanded={repliesOpen}");
    expect(communityPage).toContain("Nenhuma resposta ainda. Seja a primeira pessoa a responder");
  });

  it("pergunta da semana continua visivel e sem post automatico", () => {
    expect(communityPage).toContain("Pergunta da semana da Ella");
    expect(communityPage).toContain("fillComposer(weeklyCommunityPrompt().starter)");
  });
});

describe("Depoimentos na landing", () => {
  it("vazio honesto com acao real, sem depoimento inventado", () => {
    expect(testimonials).toContain("Ainda não há depoimentos aprovados por aqui");
    expect(testimonials).toContain("Preferimos mostrar este espaço vazio a inventar relatos");
    expect(testimonials).toContain('to="/login"');
    expect(testimonials).toContain('to="/profile"');
  });

  it("erro de carga e estado separado do vazio", () => {
    expect(testimonials).toContain("loadError");
    expect(testimonials).toContain("Não foi possível carregar os depoimentos agora");
    expect(testimonials).toContain("if (error) throw error;");
  });
});
