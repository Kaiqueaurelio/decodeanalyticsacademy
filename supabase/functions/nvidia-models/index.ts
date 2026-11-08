Deno.serve(async () => {
  const r = await fetch("https://integrate.api.nvidia.com/v1/models", { headers: { Authorization: `Bearer ${Deno.env.get("NVIDIA_API_KEY")}` } });
  const j = await r.json();
  return new Response(JSON.stringify((j.data || []).map((m: any) => m.id)), { headers: { "Content-Type": "application/json" } });
});
