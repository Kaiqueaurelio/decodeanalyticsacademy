import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { getCorsHeaders } from "../_shared/cors.ts";

/** Chave pública/secret do runtime, com os nomes novos (publishable/secret). */
function runtimeKey(...names: string[]): string | undefined {
  for (const name of names) {
    const value = Deno.env.get(name);
    if (!value) continue;
    if (value.trim().startsWith("{")) {
      try {
        const parsed = JSON.parse(value) as Record<string, string>;
        const first = Object.values(parsed)[0];
        if (first) return first;
      } catch { /* segue */ }
      continue;
    }
    return value;
  }
  return undefined;
}

const QUESTIONS_PER_SIMULADO = 20;

/**
 * Cria (ou retoma) o Simulado da Semana com 20 questões variadas, cobrindo várias disciplinas.
 * Estratégia:
 *  1. Verifica se já existe simulado em andamento — devolve.
 *  2. Senão, escolhe 20 questões objetivas no banco (exercises) priorizando:
 *     - matérias da próxima prova (calendar_events em até 14 dias)
 *     - apostilas com pomodoros recentes do usuário
 *     - distribuição justa entre disciplinas (até 4 por disciplina)
 *  3. Cria weekly_simulados + 20 weekly_simulado_answers vazios.
 */
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: getCorsHeaders(req) });

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_ANON_KEY = runtimeKey("SUPABASE_ANON_KEY", "SUPABASE_PUBLISHABLE_KEY", "SUPABASE_PUBLISHABLE_KEYS");
    const SUPABASE_SERVICE_ROLE_KEY = runtimeKey("SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEY", "SUPABASE_SECRET_KEYS");
    if (!SUPABASE_ANON_KEY || !SUPABASE_SERVICE_ROLE_KEY) {
      console.error("[weekly-simulado] chaves do runtime ausentes", {
        hasAnon: Boolean(SUPABASE_ANON_KEY), hasService: Boolean(SUPABASE_SERVICE_ROLE_KEY),
      });
      return new Response(JSON.stringify({ error: "Servidor de simulado não configurado." }), {
        status: 500, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
      });
    }

    // JWT do usuário explicitamente: getUser() sem argumento depende de
    // sessão persistida (não existe no Deno) e do header global.
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
    if (!token) {
      return new Response(JSON.stringify({ error: "Não autenticado" }), {
        status: 401, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
      });
    }
    const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser(token);
    if (userError) console.error("[weekly-simulado] getUser falhou:", userError.message);
    if (!userData?.user) {
      return new Response(JSON.stringify({ error: "Não autenticado" }), {
        status: 401, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
      });
    }
    const userId = userData.user.id;
    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    const body = await req.json().catch(() => ({}));
    const force = body?.force === true;
    const restart = body?.restart === true;
    const { data: roleRows } = await admin.from("user_roles").select("role").eq("user_id", userId).eq("role", "admin").limit(1);
    const isAdmin = Array.isArray(roleRows) && roleRows.length > 0;
    if (force && !isAdmin) {
      return new Response(JSON.stringify({ error: "Apenas administradores podem forçar a geração." }), {
        status: 403, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
      });
    }

    // 1) Simulado da semana: uma única instância por usuário. Semana no
    // fuso do aluno (servidor é UTC: domingo à noite no Brasil já é
    // segunda em UTC e a semana virava antes da hora).
    const today = new Date();
    const spToday = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
    }).format(today); // YYYY-MM-DD em São Paulo
    const weekStart = (() => {
      const d = new Date(`${spToday}T12:00:00Z`);
      d.setUTCDate(d.getUTCDate() - d.getUTCDay());
      return d.toISOString().slice(0, 10);
    })();

    if (!force) {
      const { data: weeklyExisting } = await admin
        .from("weekly_simulados")
        .select("id, status, total_questions, started_at")
        .eq("user_id", userId)
        .eq("week_start", weekStart)
        .order("started_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (weeklyExisting) {
        if (restart && weeklyExisting.status === "finished") {
          const { error: deleteError } = await admin
            .from("weekly_simulados")
            .delete()
            .eq("id", weeklyExisting.id)
            .eq("user_id", userId);
          if (deleteError) {
            console.error("restart simulado cleanup", deleteError.code);
            return new Response(JSON.stringify({ error: "Não foi possível reiniciar o simulado." }), {
              status: 500, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
            });
          }
        } else {
          return new Response(JSON.stringify({ simulado_id: weeklyExisting.id, status: weeklyExisting.status, resumed: weeklyExisting.status === "in_progress" }), {
            headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
          });
        }
      }
    }

    // 2) Provas próximas → matérias prioritárias
    const horizon = new Date(today);
    horizon.setDate(today.getDate() + 14);
    const { data: events } = await admin
      .from("calendar_events")
      .select("subject, title, event_date")
      .gte("event_date", today.toISOString().slice(0, 10))
      .lte("event_date", horizon.toISOString().slice(0, 10))
      .in("event_type", ["prova", "trabalho", "entrega"]);

    const priorityCats = new Set<string>();
    (events ?? []).forEach((e: any) => {
      const v = (e.subject || e.title || "").toString().trim();
      if (v) priorityCats.add(v.toLowerCase());
    });

    // 3) Apostilas estudadas recentemente (pomodoros nas últimas 2 semanas)
    const twoWeeksAgo = new Date(today);
    twoWeeksAgo.setDate(today.getDate() - 14);
    const { data: pomos } = await admin
      .from("pomodoro_sessions")
      .select("apostila_id")
      .eq("user_id", userId)
      .gte("created_at", twoWeeksAgo.toISOString());
    const recentApostilaIds = new Set(
      (pomos ?? []).map((p: any) => p.apostila_id).filter(Boolean)
    );

    // Modo prova das apostilas lidas: progresso real de páginas e lições.
    const [{ data: pageProg }, { data: lessonProg }] = await Promise.all([
      admin.from("apostila_page_progress").select("apostila_id").eq("user_id", userId),
      admin.from("apostila_lesson_progress")
        .select("apostila_lessons(apostila_chapters(apostila_modules(apostila_id)))")
        .eq("user_id", userId),
    ]);
    const readApostilaIds = new Set<string>();
    (pageProg ?? []).forEach((r: any) => r.apostila_id && readApostilaIds.add(r.apostila_id));
    (lessonProg ?? []).forEach((r: any) => {
      const aid = r.apostila_lessons?.apostila_chapters?.apostila_modules?.apostila_id;
      if (aid) readApostilaIds.add(aid);
    });

    // 4) Pool de exercícios objetivos publicados (respeitando o content_scope do aluno)
    const { data: scope } = await admin.rpc("get_content_scope", { _user_id: userId });
    const ENEM_CATS = ["ENEM", "Simulados ENEM"];

    let poolQuery = admin
      .from("exercises")
      .select("id, question, options, apostila_id, type, apostilas!inner(id, title, category, published)")
      .in("type", ["objective", "multiple_choice"])
      .eq("apostilas.published", true);

    if (scope === "enem_only") {
      poolQuery = poolQuery.in("apostilas.category", ENEM_CATS);
    } else {
      poolQuery = poolQuery.or(
        `category.is.null,category.not.in.(${ENEM_CATS.map((c) => `"${c}"`).join(",")})`,
        { foreignTable: "apostilas" },
      );
    }

    const { data: rawPool, error: poolError } = await poolQuery.limit(1000);
    if (poolError) {
      // Antes o erro era engolido e virava "sem exercícios com gabarito"
      // (400 enganoso). Erro de consulta é 500 com log do código.
      console.error("[weekly-simulado] pool error", poolError.code, poolError.message);
      return new Response(JSON.stringify({ error: "Não foi possível consultar os exercícios agora. Tente novamente." }), {
        status: 500, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
      });
    }
    // Gabarito saiu de exercises para exercise_answers (hardening): ler de
    // exercises devolvia pool vazio e o simulado "não montava".
    const answerByExercise = new Map<string, { correct_answer: string | null; explanation: string | null }>();
    const poolIds = (rawPool ?? []).map((ex: any) => ex.id).filter(Boolean);
    for (let i = 0; i < poolIds.length; i += 200) {
      const { data: answerRows, error: answerError } = await admin
        .from("exercise_answers")
        .select("exercise_id, correct_answer, explanation")
        .in("exercise_id", poolIds.slice(i, i + 200));
      if (answerError) {
        console.error("[weekly-simulado] answers error", answerError.code, answerError.message);
        return new Response(JSON.stringify({ error: "Não foi possível consultar os exercícios agora. Tente novamente." }), {
          status: 500, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
        });
      }
      (answerRows ?? []).forEach((r: any) => answerByExercise.set(r.exercise_id, r));
    }
    const pool = (rawPool ?? [])
      .map((ex: any) => ({ ...ex, ...(answerByExercise.get(ex.id) ?? { correct_answer: null, explanation: null }) }))
      .map((ex: any) => ({
        ...ex,
        options: Array.isArray(ex.options) ? ex.options.map((o: unknown) => String(o ?? "")) : [],
        correct_answer: typeof ex.correct_answer === "string" ? ex.correct_answer.trim().toUpperCase() : "",
        explanation: ex.explanation ?? null,
      }))
      // Só questão respondível na tela: alternativas reais e gabarito como
      // letra dentro das alternativas (a correção no servidor compara a
      // letra escolhida). Sem isso o simulado montava quebrado/sem opções.
      .filter((ex: any) =>
        ex.options.length >= 2 &&
        ex.options.every((o: string) => o.trim().length > 0) &&
        /^[A-E]$/.test(ex.correct_answer) &&
        ex.correct_answer.charCodeAt(0) - 65 < ex.options.length &&
        typeof ex.question === "string" && ex.question.trim().length > 0
      );

    if (pool.length === 0) {
      return new Response(JSON.stringify({ error: "Ainda não há exercícios com gabarito disponível para montar um simulado." }), {
        status: 400, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
      });
    }

    // 5) Score de prioridade
    const scored = pool.map((ex: any) => {
      const ap = ex.apostilas;
      const cat = (ap?.category || "Geral").toString();
      const randomBytes = new Uint32Array(1);
      crypto.getRandomValues(randomBytes);
      let score = randomBytes[0] / 0x100000000; // base aleatória pra variar
      if (priorityCats.has(cat.toLowerCase())) score += 5; // matéria de prova próxima
      if (recentApostilaIds.has(ap?.id)) score += 2; // apostila recente
      if (readApostilaIds.has(ex.apostila_id)) score += 10; // apostila já lida: modo prova
      return { ...ex, _category: cat, _score: score };
    });

    scored.sort((a: any, b: any) => b._score - a._score);

    // 6) Diversidade: no máx 4 por disciplina, no máx 2 da mesma apostila
    const picked: any[] = [];
    const perSubject = new Map<string, number>();
    const perApostila = new Map<string, number>();

    for (const ex of scored) {
      if (picked.length >= QUESTIONS_PER_SIMULADO) break;
      const subj = ex._category;
      const ap = ex.apostila_id;
      if ((perSubject.get(subj) ?? 0) >= 4) continue;
      if ((perApostila.get(ap) ?? 0) >= 2) continue;
      picked.push(ex);
      perSubject.set(subj, (perSubject.get(subj) ?? 0) + 1);
      perApostila.set(ap, (perApostila.get(ap) ?? 0) + 1);
    }

    // 7) Se faltar (poucos exercícios), preenche relaxando a restrição
    if (picked.length < QUESTIONS_PER_SIMULADO) {
      for (const ex of scored) {
        if (picked.length >= QUESTIONS_PER_SIMULADO) break;
        if (picked.find((p) => p.id === ex.id)) continue;
        picked.push(ex);
      }
    }

    if (picked.length === 0) {
      return new Response(JSON.stringify({ error: "Sem exercícios disponíveis." }), {
        status: 400, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
      });
    }

    // 8) Cria o simulado
    const { data: simulado, error: simErr } = await admin
      .from("weekly_simulados")
      .insert({
        user_id: userId,
        week_start: weekStart,
        status: "in_progress",
        total_questions: picked.length,
      })
      .select()
      .single();

    if (simErr || !simulado) {
      console.error("create simulado", simErr);
      return new Response(JSON.stringify({ error: "Não foi possível criar o simulado." }), {
        status: 500, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
      });
    }

    // 9) Insere as 20 questões
    const answers = picked.map((ex: any, idx: number) => ({
      simulado_id: simulado.id,
      user_id: userId,
      question_index: idx,
      exercise_id: ex.id,
      apostila_id: ex.apostila_id,
      subject: ex._category,
      question: ex.question,
      options: ex.options,
      correct_answer: ex.correct_answer,
      explanation: ex.explanation,
    }));

    const { error: ansErr } = await admin.from("weekly_simulado_answers").insert(answers);
    if (ansErr) {
      console.error("insert answers", ansErr);
      await admin.from("weekly_simulados").delete().eq("id", simulado.id);
      return new Response(JSON.stringify({ error: "Falha ao inserir questões." }), {
        status: 500, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({
      simulado_id: simulado.id,
      total: picked.length,
      subjects: Array.from(perSubject.keys()),
    }), { headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } });
  } catch (e) {
    console.error("generate-weekly-simulado error:", e);
    return new Response(JSON.stringify({ error: "Não foi possível gerar o simulado." }), {
      status: 500, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
    });
  }
});
