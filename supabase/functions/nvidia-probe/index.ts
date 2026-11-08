const MODELS = ["openai/gpt-oss-20b", "nvidia/nemotron-3.5-lightning-30b-a3b", "nvidia/nemotron-nano-3-30b-a3b", "deepseek-ai/deepseek-v4.1-flash", "moonshotai/kimi-k2.6", "mistralai/mistral-large-4-1t-a52b", "nvidia/nemotron-3-super-120b-a12b", "nvidia/llama-3.1-nemotron-70b-instruct", "mistralai/mistral-large-2-instruct"];
Deno.serve(async () => {
  const key = Deno.env.get("NVIDIA_API_KEY");
  const out = await Promise.all(MODELS.map(async (model) => {
    const t = Date.now();
    try {
      const r = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
        method: "POST", signal: AbortSignal.timeout(45000),
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({ model, messages: [{ role: "user", content: "Diga oi" }], max_tokens: 20,
          tools: [{ type: "function", function: { name: "ping", description: "ping", parameters: { type: "object", properties: {} } } }] }),
      });
      return { model, status: r.status, ms: Date.now() - t };
    } catch (e) { return { model, status: String(e).slice(0, 40), ms: Date.now() - t }; }
  }));
  return new Response(JSON.stringify(out), { headers: { "Content-Type": "application/json" } });
});
