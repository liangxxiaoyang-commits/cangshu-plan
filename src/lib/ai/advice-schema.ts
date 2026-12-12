import { z } from "zod";

export const PortfolioAdviceSchema = z.object({
  healthScore: z.number().min(0).max(100),
  headline: z.string().trim().min(1).max(40),
  defaultStance: z.string().trim().min(1).max(300),
  actionChecklist: z
    .array(
      z.object({
        priority: z.enum(["high", "medium", "low"]),
        title: z.string().trim().min(1).max(60),
        rationale: z.string().trim().min(1).max(400),
        counterArgument: z.string().trim().min(1).max(400),
        invalidationCondition: z.string().trim().min(1).max(400),
      }),
    )
    .max(4),
  riskAlerts: z
    .array(z.string().trim().min(1).max(200))
    .max(6),
  mindsetNote: z.string().trim().min(1).max(300),
  disclaimer: z
    .string()
    .trim()
    .max(300)
    .default(
      "本报告基于个人记录数据生成，仅作配置纪律复盘参考，不构成投资建议。",
    ),
});

export type PortfolioAdvice = z.infer<typeof PortfolioAdviceSchema>;
