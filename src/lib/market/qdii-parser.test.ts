import { describe, expect, it } from "vitest";

import { parseTencentQuotes } from "./qdii-parser";

function makeQuote(
  code: string,
  price: string,
  iopv: string,
  time: string,
): string {
  const fields = Array.from({ length: 88 }, () => "");
  fields[0] = "1";
  fields[1] = "测试ETF";
  fields[2] = code;
  fields[3] = price;
  fields[30] = time;
  fields[78] = iopv;
  return `v_sh${code}="${fields.join("~")}";`;
}

const SAMPLE = [
  makeQuote("513100", "2.055", "1.7341", "20261211161455"),
  makeQuote("513500", "2.528", "2.2350", "20261211161451"),
].join("\n");

describe("parseTencentQuotes", () => {
  it("parses price, IOPV, premium, and quote time", () => {
    const quotes = parseTencentQuotes(SAMPLE);
    const ndx = quotes.get("513100");
    const spx = quotes.get("513500");

    expect(ndx).toBeDefined();
    expect(ndx?.priceFen).toBe(206);
    expect(ndx?.iopvFen).toBe(173);
    expect(ndx?.premiumBp).toBe(1_851);
    expect(ndx?.dataAsof.toISOString()).toBe(
      "2026-12-11T08:14:55.000Z",
    );

    expect(spx).toBeDefined();
    expect(spx?.premiumBp).toBeGreaterThan(1_000);
  });

  it("skips malformed or zero-value quotes", () => {
    const quotes = parseTencentQuotes(
      [
        makeQuote("513100", "0", "0", "20261211161455"),
        makeQuote("999999", "abc", "1", "20261211161455"),
      ].join("\n"),
    );

    expect(quotes.size).toBe(0);
  });
});
