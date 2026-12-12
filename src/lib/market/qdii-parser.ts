export interface ParsedQdiiQuote {
  code: string;
  /** 最新价，单位：分（四舍五入，仅用于展示） */
  priceFen: number;
  /** IOPV，单位：分（四舍五入，仅用于展示） */
  iopvFen: number;
  /** 溢价率，单位：bp；正数表示溢价 */
  premiumBp: number;
  dataAsof: Date;
}

const QUOTE_PATTERN = /v_(sh|sz)(\d{6})="([^"]*)"/g;

function parseQuoteTime(value: string | undefined): Date {
  const match = value
    ? /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(value)
    : null;
  if (!match) return new Date();

  const date = new Date(
    `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${match[6]}+08:00`,
  );
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

/**
 * 解析腾讯行情文本。
 *
 * 关键字段（0 开始计数）：
 * - [3] 最新价
 * - [30] 行情时间 YYYYMMDDHHmmss
 * - [78] IOPV
 */
export function parseTencentQuotes(
  text: string,
): Map<string, ParsedQdiiQuote> {
  const result = new Map<string, ParsedQdiiQuote>();

  for (const match of text.matchAll(QUOTE_PATTERN)) {
    const code = match[2]!;
    const fields = match[3]!.split("~");
    const price = Number(fields[3]);
    const iopv = Number(fields[78]);

    if (
      !Number.isFinite(price) ||
      !Number.isFinite(iopv) ||
      price <= 0 ||
      iopv <= 0
    ) {
      continue;
    }

    const priceScaled = Math.round(price * 10_000);
    const iopvScaled = Math.round(iopv * 10_000);
    if (priceScaled <= 0 || iopvScaled <= 0) continue;

    result.set(code, {
      code,
      priceFen: Math.round(price * 100),
      iopvFen: Math.round(iopv * 100),
      premiumBp: Math.round(
        ((priceScaled - iopvScaled) * 10_000) / iopvScaled,
      ),
      dataAsof: parseQuoteTime(fields[30]),
    });
  }

  return result;
}
