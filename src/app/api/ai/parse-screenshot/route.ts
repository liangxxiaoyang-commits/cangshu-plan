import { createOpenAI } from "@ai-sdk/openai";
import { generateObject } from "ai";
import { NextResponse } from "next/server";

import { ParsedHoldingsSchema } from "@/lib/ai/holding-schema";

export const maxDuration = 60;

const MAX_IMAGES = 3;
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const MAX_TOTAL_BASE64 = 4_500_000;

const SYSTEM_PROMPT = `你是中国个人理财持仓截图识别助手。请从截图中提取所有可见的基金、债券、黄金、货币基金、美港股等持仓条目。

规则：
1. 只提取“持有金额 / 持仓市值 / 总市值”；忽略“昨日收益”“累计收益”“持有收益”“可用金额”等。
2. 每一条归类到以下四类之一：
   - cash：现金、货币基金
   - fixed_income：债券、中短债、纯债、固收
   - global_equity：股票、权益、美股、港股、QDII、指数基金
   - gold：黄金 ETF、积存金、实物黄金
3. 判断币种：人民币 CNY、美元 USD、港币 HKD；金额以“元”为单位输出数字，不要带货币符号或千分位。
4. 截图模糊、金额缺失或无法确定时，把 confidence 设为 low，并在 note 中说明；严禁编造名称或金额。
5. 不要合并不同平台的资产；同名但不同平台请分别列出。
6. 只输出结构化结果，不要输出额外解释。`;

interface ImageInput {
  base64: string;
  mediaType: string;
}

function parseImageDataUrl(value: string): ImageInput | null {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=\s]+)$/.exec(
    value,
  );
  if (!match) return null;
  const base64 = match[2]!.replace(/\s+/g, "");
  if (!base64) return null;
  return { mediaType: match[1]!, base64 };
}

export async function POST(request: Request) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { message: "AI 服务未配置，请先在部署环境填写密钥" },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { message: "请求格式错误" },
      { status: 400 },
    );
  }

  if (typeof body !== "object" || body === null) {
    return NextResponse.json(
      { message: "请求内容不完整" },
      { status: 400 },
    );
  }

  const rawImages = (body as { images?: unknown }).images;
  if (
    !Array.isArray(rawImages) ||
    rawImages.length === 0 ||
    rawImages.length > MAX_IMAGES
  ) {
    return NextResponse.json(
      { message: "请上传 1~3 张截图" },
      { status: 400 },
    );
  }

  const images: ImageInput[] = [];
  let totalBase64Length = 0;

  for (let index = 0; index < rawImages.length; index += 1) {
    const value = rawImages[index];
    if (typeof value !== "string") {
      return NextResponse.json(
        { message: `第 ${index + 1} 张截图格式错误` },
        { status: 400 },
      );
    }

    const parsed = parseImageDataUrl(value);
    if (!parsed) {
      return NextResponse.json(
        { message: `第 ${index + 1} 张截图格式不受支持` },
        { status: 400 },
      );
    }

    const bytes = Buffer.from(parsed.base64, "base64").byteLength;
    if (bytes > MAX_IMAGE_BYTES) {
      return NextResponse.json(
        { message: `第 ${index + 1} 张截图超过 2MB，请重新压缩` },
        { status: 400 },
      );
    }

    totalBase64Length += parsed.base64.length;
    images.push(parsed);
  }

  if (totalBase64Length > MAX_TOTAL_BASE64) {
    return NextResponse.json(
      { message: "截图总大小过大，请减少张数或重新压缩" },
      { status: 400 },
    );
  }

  try {
    const provider = createOpenAI({
      apiKey,
      baseURL:
        process.env.OPENROUTER_BASE_URL ??
        "https://openrouter.ai/api/v1",
    });
    const modelId =
      process.env.OPENROUTER_MODEL ?? "google/gemma-4-26b-a4b-it";
    const model = provider.chat(
      modelId as Parameters<typeof provider.chat>[0],
    );

    const userContent = [
      {
        type: "text" as const,
        text: "请识别这些持仓截图，按规则输出所有可见的持仓条目。",
      },
      ...images.map((image) => ({
        type: "image" as const,
        image: image.base64,
        mediaType: image.mediaType,
      })),
    ];

    const result = await generateObject({
      model,
      schema: ParsedHoldingsSchema,
      schemaName: "holdings",
      schemaDescription: "从持仓截图识别出的资产列表",
      temperature: 0.1,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: userContent }],
    });

    const items = result.object.items.map((item) => ({
      ...item,
      name: item.name.trim(),
      platform: item.platform?.trim() || null,
      note: item.note?.trim() || null,
      amountYuan: Math.round(item.amountYuan * 100) / 100,
    }));

    return NextResponse.json({
      ok: true,
      data: {
        items,
        warnings: result.object.warnings ?? [],
      },
    });
  } catch (error) {
    console.error(
      "截图识别失败",
      error instanceof Error ? error.message : error,
    );
    return NextResponse.json(
      {
        message:
          "识别失败，请稍后重试；也可以直接手动录入，不会影响保存。",
      },
      { status: 502 },
    );
  }
}
