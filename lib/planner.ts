import { z } from "zod";
export const providers = {
  Gemini: {
    key: "GEMINI_API_KEY",
    model: "GEMINI_MODEL",
    fallback: "gemini-helium",
    url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
  },
  Nemotron: {
    key: "NVIDIA_API_KEY",
    model: "NVIDIA_MODEL",
    fallback: "nvidia/nemotron-3-ultra-550b-a55b",
    url: "https://integrate.api.nvidia.com/v1/chat/completions",
  },
};
export const input = z.object({
  prompt: z.string().trim().min(3).max(600),
  budget: z.number().int().positive().max(1000000),
  options: z.array(z.array(z.string().max(100)).min(1).max(30)).length(3),
  models: z
    .array(z.enum(["Gemini", "Nemotron"]))
    .min(1)
    .max(2)
    .default(["Gemini"]),
});
export async function propose(
  model: keyof typeof providers,
  request: z.infer<typeof input>,
  key: string,
  send = fetch,
) {
  const config = providers[model],
    start = Date.now();
  const system =
    'Plan a simulated one-night Marrow Point trip. Choose one listing per requested service using only exact names from the three supplied lists, ordered room, tour, pizza. Use null for unrequested services. Fixed demo prices are INR 7000, 3000, 1000 per service. Explain any budget conflict. Never claim to execute anything. Return only JSON {"choices":["exact name",null,null],"reason":"short explanation"}.';
  const requestOnce = () =>
    send(config.url, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(45000),
      body: JSON.stringify({
        model: process.env[config.model] || config.fallback,
        max_tokens: 2048,
        messages: [
          { role: "system", content: system },
          {
            role: "user",
            content: JSON.stringify({
              request: request.prompt,
              options: request.options,
              budget: request.budget,
            }),
          },
        ],
      }),
    });
  let response = await requestOnce();
  if (model === "Gemini" && [502, 503, 504].includes(response.status)) {
    await response.body?.cancel();
    await new Promise((resolve) => setTimeout(resolve, 750));
    response = await requestOnce();
  }
  if (!response.ok) throw Error("Provider returned HTTP " + response.status);
  const data = await response.json();
  const raw = data.choices[0].message.content
    .replace(/<think>[\s\S]*?<\/think>/g, "")
    .trim()
    .replace(/^```(json)?|```$/gi, "");
  const plan = z
    .object({
      choices: z.array(z.string().nullable()).length(3),
      reason: z.string().max(600),
    })
    .parse(JSON.parse(raw));
  if (
    !plan.choices.some(Boolean) ||
    plan.choices.some(
      (item, i) => item !== null && !request.options[i].includes(item),
    )
  )
    throw Error("Invalid selection");
  return {
    model,
    ...plan,
    ms: Date.now() - start,
    tokens: data.usage?.total_tokens,
  };
}
