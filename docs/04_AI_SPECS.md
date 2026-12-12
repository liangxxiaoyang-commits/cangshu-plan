# 04_AI_SPECS.md - 仓鼠计划 AI 截图解析与配置顾问规范 (v2.0)

统一通过 Vercel AI SDK 的 `generateObject` 调用，强制 Zod 校验返回结构。默认模型为当前可用的视觉模型 `google/gemma-4-26b-a4b-it`（OpenRouter），支持在设置页或 `OPENROUTER_MODEL` 切换；模型 ID 会随供应商下架变化，切换时需确认其支持图片与结构化输出。

## 场景 A：持仓截图多模态识别 (`POST /api/ai/parse-screenshot`)
- **输入**：1~3 张压缩后的持仓截图（Base64，宽 <= 1400px，单张 <= 2MB）。
- **System Prompt 核心指令**：
  > 你是中国个人理财持仓识别助手。请从截图中提取所有可见的持仓基金、债券、黄金、货币基金或美港股条目。
  > 1. 只提取「持有金额/总市值」，忽略「昨日收益」和「累计收益」。
  > 2. 自动归类到 `cash` / `fixed_income` / `global_equity` / `gold`。
  > 3. 自动判断币种（`CNY` / `USD` / `HKD`），金额以元为单位输出数字（后端再统一转为整数分）。
  > 4. 数字模糊或存疑时将 `confidence` 设为 `"low"` 并在 `note` 提醒人工核对，严禁编造数字。
- **交互红线**：AI 识别结果**绝不直接入库**，必须渲染在可编辑核对表中，高亮 `confidence !== "high"` 条目，用户点击「确认导入」后才写入表单。

## 场景 B：AI 资产配置诊断顾问 (`POST /api/ai/advise`)
- **定位**：有边界的复盘教练与风控雷达，**不是自动投顾**，严禁直接修改政策或持仓。
- **输入上下文**：全部由确定性纯函数预先算好（当前持仓、偏离度 bp、本月建议加仓清单、应急金水位、近期收益率、QDII 溢价状态、用户未来 3~5 年大额支出备注）。
- **System Prompt 铁律**：
  > 1. 严禁重新计算任何金额或百分比，必须严格引用输入 JSON 中的数字。
  > 2. 默认立场为「遵守既定政策、减少折腾、默认不操作」；若提出任何战术微调建议，单次幅度不得超过 ±500 bp。
  > 3. 每条核心建议必须同时给出**依据**、**反方观点（为什么可能错）**以及**失效条件（什么情况下该建议作废）**。
  > 4. 严禁推荐具体个股代码或承诺收益。
- **Zod 输出 Schema**：
```ts
const PortfolioAdviceSchema = z.object({
  healthScore: z.number().min(0).max(100),
  headline: z.string().describe("一句话本月核心结论，不超过25字"),
  defaultStance: z.string().describe("为什么本月默认按原定政策执行/不折腾"),
  actionChecklist: z.array(z.object({
    priority: z.enum(["high", "medium", "low"]),
    title: z.string(),
    rationale: z.string().describe("建议依据"),
    counterArgument: z.string().describe("反方观点：这条建议可能的风险或误判点"),
    invalidationCondition: z.string().describe("失效条件：出现什么情况时应放弃此建议"),
  })).max(4),
  riskAlerts: z.array(z.string()).describe("QDII高溢价、严重偏离、数据过期或大额支出流动性风险"),
  mindsetNote: z.string().describe("结合当前盈亏给出的简短长期定投心态建议"),
  disclaimer: z.string().default("本报告基于个人记录数据生成，仅作配置纪律复盘参考，不构成投资建议。"),
});
```
