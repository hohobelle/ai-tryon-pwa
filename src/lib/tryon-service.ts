import pLimit from "p-limit";
import { urlToDataUrl } from "@/lib/image";
import type { RuntimeMode, TryOnRequest, TryOnResult } from "@/lib/types";

const limit = pLimit(2);

interface ITryOnRuntime {
  run(input: TryOnRequest): Promise<{ image: string; model: string }>;
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function pollTask(queryUrl: string): Promise<string> {
  for (let i = 0; i < 60; i += 1) {
    const r = await fetch(queryUrl, { method: "GET" });
    if (!r.ok) throw new Error(`task query failed: ${r.status}`);
    const j = (await r.json()) as { status?: string; url?: string; result?: { url?: string }; error?: string };
    if (j.status === "completed") {
      const u = j.url ?? j.result?.url;
      if (!u) throw new Error("任务完成但没有返回图片 URL");
      return u;
    }
    if (j.status === "failed") throw new Error(j.error || "任务失败");
    await sleep(2500);
  }
  throw new Error("任务超时，请重试");
}

async function parseAsyncTask(responseJson: unknown): Promise<{ taskId?: string; queryUrl?: string }> {
  if (!responseJson || typeof responseJson !== "object") return {};
  const root = responseJson as Record<string, unknown>;

  const taskId = typeof root.task_id === "string" ? root.task_id : undefined;
  const queryUrl = typeof root.query_url === "string" ? root.query_url : undefined;
  if (taskId || queryUrl) return { taskId, queryUrl };

  const choices = root.choices;
  if (Array.isArray(choices) && choices.length > 0) {
    const msg = (choices[0] as { message?: { content?: string } })?.message?.content;
    if (typeof msg === "string") {
      try {
        const nested = JSON.parse(msg) as { task_id?: string; query_url?: string };
        return { taskId: nested.task_id, queryUrl: nested.query_url };
      } catch {
        return {};
      }
    }
  }

  return {};
}

class CloudRuntime implements ITryOnRuntime {
  private krapiBase = process.env.KRAPI_BASE_URL ?? "https://ai.krapi.cn/v1";

  async run(input: TryOnRequest): Promise<{ image: string; model: string }> {
    const apiKey = input.userApiKey?.trim();
    if (!apiKey) throw new Error("请先填写 API Key");

    const requestedModel = input.options.cloudModel || "gpt-image-2";
    const modelMap: Record<string, string> = {
      "GPT-Image2-1k": "gpt-image-2",
      "gpt-image2-1k": "gpt-image-2",
      "nano-banana2-1k": "nano-banana-2",
      "gemini-3-pro-preview": "gemini-3-pro-preview",
      "gpt-image-2": "gpt-image-2",
    };
    const model = modelMap[requestedModel] ?? requestedModel;
    const isGeminiLike = model.toLowerCase().includes("gemini");
    const prompt = input.userPrompt?.trim()
      ? `请将人物上衣替换为参考服装，保持人物姿态、脸部和背景不变，真实自然。额外要求：${input.userPrompt.trim()}`
      : "请将人物上衣替换为参考服装，保持人物姿态、脸部和背景不变，真实自然。";

    const endpoint = process.env.CUSTOM_TRYON_API_ENDPOINT
      || (isGeminiLike ? `${this.krapiBase}/chat/completions` : `${this.krapiBase}/images/edits`);

    const requestBody = isGeminiLike
      ? {
          model,
          messages: [
            {
              role: "user",
              content: [
                { type: "image_url", image_url: { url: input.personImage } },
                { type: "image_url", image_url: { url: input.clothImage } },
                { type: "text", text: prompt },
              ],
            },
          ],
          stream: false,
          aspectRatio: input.options.outputRatio,
        }
      : {
          model,
          prompt,
          size: "1536x2048",
          n: 1,
          images: [{ image_url: input.personImage }, { image_url: input.clothImage }],
        };

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const t = await response.text().catch(() => "");
      if (t.includes("model_not_found")) {
        throw new Error(`模型不可用（${requestedModel}）。请切换为 gpt-image-2 或联系平台开通该模型渠道。`);
      }
      throw new Error(`API 请求失败 ${response.status}: ${t.slice(0, 180)}`);
    }

    const payload = (await response.json()) as Record<string, unknown>;

    if (isGeminiLike) {
      const choices = payload.choices;
      if (Array.isArray(choices) && choices.length > 0) {
        const maybeUrl = (choices[0] as { message?: { content?: string } })?.message?.content;
        if (typeof maybeUrl === "string" && maybeUrl.startsWith("http")) {
          return { image: await urlToDataUrl(maybeUrl), model: requestedModel };
        }
      }
    }

    const directData = payload.data;
    if (Array.isArray(directData) && directData.length > 0) {
      const first = directData[0] as { url?: string };
      if (first?.url) return { image: await urlToDataUrl(first.url), model: requestedModel };
    }

    const task = await parseAsyncTask(payload);
    const queryUrl = task.queryUrl || (task.taskId ? `https://ai.krnorth.top/task/${task.taskId}` : "");
    if (!queryUrl) throw new Error("未返回图片或任务 ID");

    const finalUrl = await pollTask(queryUrl);
    return { image: await urlToDataUrl(finalUrl), model: requestedModel };
  }
}

const cloudRuntime = new CloudRuntime();

async function runWithRuntime(_mode: RuntimeMode, input: TryOnRequest): Promise<{ image: string; model: string }> {
  return cloudRuntime.run(input);
}

export async function runTryOn(input: TryOnRequest): Promise<TryOnResult> {
  return limit(async () => {
    const effectiveMode: RuntimeMode = "cloud";
    const result = await runWithRuntime(effectiveMode, input);
    return {
      resultImage: result.image,
      runtimeUsed: effectiveMode,
      fallbackApplied: false,
      modelUsed: result.model,
    };
  });
}
