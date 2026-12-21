import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const ellaChat = readFileSync("supabase/functions/ella-chat/index.ts", "utf8");
const ellaClient = readFileSync("src/components/ella/EllaChat.tsx", "utf8");

describe("Ella sem resposta intermitente (21/12/2026)", () => {
  it("pergunta curta nunca usa max_tokens abaixo de 2048", () => {
    // Com teto baixo o modelo gasta tudo em reasoning e devolve vazio.
    expect(ellaChat).toContain("max_tokens: shortQuestion ? 2048 : 4096");
    expect(ellaChat).not.toContain("shortQuestion ? 512");
  });

  it("stream vazio tenta de novo em vez de aceitar como sucesso", () => {
    expect(ellaChat).toContain("emptyRetries < 2");
    expect(ellaChat).toContain("stream vazio model=");
    expect(ellaChat).toContain("finishReason");
  });

  it("cliente não mostra mais o seco (sem resposta)", () => {
    expect(ellaClient).not.toContain('"(sem resposta)"');
    expect(ellaClient).toContain("Não consegui responder agora");
  });
});
