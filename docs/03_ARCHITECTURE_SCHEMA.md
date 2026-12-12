# 03_ARCHITECTURE_SCHEMA.md - 仓鼠计划技术架构与数据模型 (v2.0)

## 1. 极简全栈架构（Next.js + Supabase + Vercel）
- **单仓库全栈**：Next.js 15 App Router（Server Actions + Route Handlers `/api/*`）。
- **单用户鉴权**：环境变量 `APP_ACCESS_PIN` 登录，签发 30 天 HttpOnly Cookie；Middleware 拦截所有页面与 `/api/*`（`/api/cron/*` 校验 `Authorization: Bearer ${CRON_SECRET}`）。
- **安卓 PWA 体验**：
  - `src/app/manifest.ts`：`display: "standalone"`、自适应图标、主题色。
  - 手机端底部 Tab 栏：总览 (`/`) | 记一笔 (`/record`) | 工具 (`/tools`) | 复盘 (`/analytics`) | AI (`/advisor`)。
  - 顶部栏常驻「防窥模式」小眼睛开关（状态存 `localStorage`，全局隐藏金额）。

## 2. 安卓友好发薪日与续保提醒引擎
- `vercel.json` 配置每天 UTC 01:00（北京时间 09:00）触发 `GET /api/cron/payday-reminder`。
- 检查两类触发条件：
  1. 今天是否等于用户 `paydayOfMonth`（无该日则取月末）且本月尚未录入快照。
  2. `InsuranceReminder` 中是否有保单距离到期日 `<= 15 天` 且今年尚未提醒。
- **多通道推送适配器 (`src/lib/notify/dispatcher.ts`)**：按环境变量自动启用已配置的通道，完美绕开国内安卓杀后台与 FCM 限制：
  - **Server酱 / PushPlus**（微信直达，国内安卓最稳）
  - **飞书 / 钉钉群机器人 Webhook**（免费无限制）
  - **ntfy**（开源安卓 App 推送，支持自建或 `ntfy.sh`）
  - **Resend 邮件**（兜底备份）

## 3. 完整 Prisma Schema (`prisma/schema.prisma`)

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model UserSettings {
  id                   String   @id @default("default")
  monthlyBudgetFen     Int      @default(500000)         // 5000.00 元
  monthlyExpenseFen    Int      @default(500000)         // 基本月开支，用于算应急金月数
  emergencyTargetMonth Int      @default(6)              // 目标应急金月数
  emergencyMode        String   @default("PROPORTIONAL") // STRICT | PROPORTIONAL
  cashOverflowStrategy String   @default("PROPORTIONAL") // PROPORTIONAL | FIXED_INCOME
  minTradeFen          Int      @default(10000)          // 最小交易额 100.00 元
  paydayOfMonth        Int      @default(10)
  riskMaxDrawdownBp    Int      @default(1500)           // 最大回撤容忍度 15%
  upcomingExpensesNote String?                           // 未来3-5年大额用钱计划
  aiProvider           String   @default("google")       // google | openai | anthropic
  aiModel              String   @default("gemini-2.5-flash")
  updatedAt            DateTime @updatedAt
}

// 目标配置政策版本化（严禁直接覆盖，每次修改留痕）
model PolicyVersion {
  id              String           @id @default(cuid())
  versionNumber   Int              @unique @default(autoincrement())
  reason          String           // 修改原因，如 "初始配置" / "年底降低权益比例"
  targetsBpJson   String           // JSON: {"cash":1500,"fixed_income":3500,"global_equity":3500,"gold":1500}
  warnBandBp      Int              @default(500)  // ±5% 警告
  rebalanceBandBp Int              @default(1000) // ±10% 触发再平衡
  isActive        Boolean          @default(true)
  createdAt       DateTime         @default(now())
  recommendations Recommendation[]
}

model MonthlySnapshot {
  id                 String         @id @default(cuid())
  monthKey           String         @unique // "YYYY-MM"
  recordedAt         DateTime       @default(now())
  newContributionFen Int            @default(0)
  totalValueFen      Int
  fxRatesJson        String         // JSON: {"USD": 72500, "HKD": 9300, "CNY": 10000}
  fxAsof             DateTime
  note               String?
  items              SnapshotItem[]
}

model SnapshotItem {
  id                String          @id @default(cuid())
  snapshotId        String
  snapshot          MonthlySnapshot @relation(fields: [snapshotId], references: [id], onDelete: Cascade)
  categoryKey       String          // cash | fixed_income | global_equity | gold
  name              String          // 如 "易方达纳斯达克100联接A"
  platform          String?         // 支付宝 / 天天基金 / 招行
  currency          String          @default("CNY") // CNY | USD | HKD
  originalAmountFen Int
  amountCNYFen      Int
}

// 确定性月度建议（幂等、可复现、可审计）
model Recommendation {
  id              String               @id @default(cuid())
  monthKey        String
  policyVersionId String
  policyVersion   PolicyVersion        @relation(fields: [policyVersionId], references: [id])
  dataAsof        DateTime
  digest          String               @unique // 输入指纹，防重复生成
  inputsJson      String               // 完整输入快照，保证100%可复现
  summary         String
  status          String               @default("PROPOSED") // PROPOSED | COMPLETED | SKIPPED
  createdAt       DateTime             @default(now())
  items           RecommendationItem[]
}

model RecommendationItem {
  id               String         @id @default(cuid())
  recommendationId String
  recommendation   Recommendation @relation(fields: [recommendationId], references: [id], onDelete: Cascade)
  categoryKey      String
  action           String         // BUY | HOLD | REBALANCE_SELL | FILL_EMERGENCY
  suggestedFen     Int
  actualFen        Int?           // 用户打卡时填写的实际执行金额
  driftBp          Int            // 当前偏离度 bp
  reason           String
  status           String         @default("PENDING") // PENDING | CONFIRMED | SKIPPED
  executedAt       DateTime?
}

model QdiiWatchItem {
  id            String    @id @default(cuid())
  code          String    @unique // 如 "513100"
  name          String            // 如 "纳指ETF"
  categoryKey   String            // global_equity | gold
  lastPriceFen  Int?
  iopvFen       Int?
  premiumBp     Int?              // 溢价率 bp，如 420 表示 4.20%
  purchaseLimit String?           // 如 "场外联接单日限购100元"
  sourceType    String    @default("AUTO") // AUTO | MANUAL
  dataAsof      DateTime?
  updatedAt     DateTime  @updatedAt
}

model ExchangeRateCache {
  currency   String   @id // USD | HKD
  rateScaled Int      // 乘以 10000 的整数，如 7.25 -> 72500
  dataAsof   DateTime
  updatedAt  DateTime @updatedAt
}

model InsuranceReminder {
  id               String    @id @default(cuid())
  name             String    // 如 "支付宝好医保·长期医疗"
  renewalMonthDay  String    // "MM-DD"，如 "11-15"
  annualPremiumFen Int?
  lastNotifiedYear Int?
  note             String?
}

model AiAdviceLog {
  id          String   @id @default(cuid())
  monthKey    String
  provider    String
  model       String
  dataAsof    DateTime
  headline    String
  payloadJson String   // 含反方观点与失效条件的完整 Zod JSON
  createdAt   DateTime @default(now())
}
```
