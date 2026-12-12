import { z } from "zod";

export const HOLDING_CATEGORIES = [
  "cash",
  "fixed_income",
  "global_equity",
  "gold",
] as const;

export const HOLDING_CURRENCIES = ["CNY", "USD", "HKD"] as const;

export const ParsedHoldingItemSchema = z.object({
  name: z.string().trim().min(1).max(80),
  platform: z.string().trim().max(40).nullable().optional(),
  categoryKey: z.enum(HOLDING_CATEGORIES),
  currency: z.enum(HOLDING_CURRENCIES),
  amountYuan: z.coerce
    .number()
    .finite()
    .nonnegative()
    .max(1_000_000_000),
  confidence: z.enum(["high", "medium", "low"]),
  note: z.string().trim().max(200).nullable().optional(),
});

export const ParsedHoldingsSchema = z.object({
  items: z.array(ParsedHoldingItemSchema).max(50),
  warnings: z.array(z.string().trim().max(200)).max(10).optional(),
});

export type ParsedHoldingItem = z.infer<
  typeof ParsedHoldingItemSchema
>;

export type ParsedHoldings = z.infer<typeof ParsedHoldingsSchema>;
