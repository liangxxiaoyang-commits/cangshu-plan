# 仓鼠计划

个人自用的跨端资产配置驾驶舱：每月花 30 秒记录一次持仓，系统按固定规则算出「本月该买啥」，并用长期复盘替代盯盘。

- **Web + 安卓 PWA**：同一套 Next.js 代码，手机可添加到主屏幕全屏使用。
- **增量再平衡**：优先用新增资金补低配资产，少卖出、少折腾。
- **确定性计算**：金额全部用整数分、比例全部用整数基点；AI 只负责复盘表达，不参与算钱。
- **单用户 PIN 登录**：适合个人部署在自己的 Vercel + Supabase 上。

---

## 1. 功能一览

| 模块 | 能力 |
| --- | --- |
| 总览 | 应急金水位、总资产占比环形图、本月建议、执行打卡 |
| 记一笔 | 复制上月持仓、多币种折算、手动修正汇率、截图识别候选条目 |
| 设置 | 四类资产目标比例版本化、应急金/发薪日、保险提醒、AI 与推送状态 |
| QDII 看板 | 价格、IOPV、溢价率、限购说明、自动刷新与手动修正 |
| 工具 | 市场大跌压力测试、年终奖分批建仓计算器 |
| 复盘 | 总资产/累计本金曲线、占比堆叠图、月度收益与打卡率、CSV/JSON 备份恢复 |
| AI 顾问 | 健康分、默认不操作立场、带反方观点与失效条件的行动清单 |
| 提醒 | 发薪日未记录提醒、保险续保前 15 天提醒、多通道推送 |

---

## 2. 技术栈

- Next.js 15（App Router）+ React 19 + TypeScript strict
- Tailwind CSS 3 + shadcn 风格组件配置
- PostgreSQL（Supabase / Neon）+ Prisma ORM
- Recharts
- Vercel AI SDK + OpenRouter + Zod
- Vitest
- Vercel Cron + PushPlus / Server酱 / 飞书 / ntfy / Resend

---

## 3. 本地运行

### 3.1 前置要求

- Node.js 22 LTS
- npm 10+
- 一个 PostgreSQL 数据库（推荐 Supabase 或 Neon 免费版）

当前项目也可以在项目内使用便携 Node：

```text
.tools/node/     # 已 gitignore，可选
```

### 3.2 安装与初始化

```bash
git clone <your-repo-url> cangshu-plan
cd cangshu-plan
npm install
```

复制环境变量：

```bash
# macOS / Linux
cp .env.example .env

# Windows PowerShell
Copy-Item .env.example .env
```

填写 `.env` 中的数据库、PIN、AI 和推送配置，然后初始化数据库：

```bash
npm run db:push
npm run db:seed
```

`db:seed` 是幂等的：会创建默认设置、初始政策版本（现金/债券/权益/黄金 = 15%/35%/35%/15%）和 3 个 QDII 监控项。

### 3.3 启动

```bash
npm run dev
```

打开 `http://localhost:3000`，输入 `.env` 里的 `APP_ACCESS_PIN` 登录。

### 3.4 质量检查

```bash
npm run typecheck
npm run test
npm run build
```

核心金融计算、鉴权、QDII 解析、AI Schema、提醒日期均有 Vitest 覆盖。

---

## 4. 环境变量

完整示例见 `.env.example`。不要提交 `.env`。

### 4.1 数据库

| 变量 | 说明 |
| --- | --- |
| `DATABASE_URL` | 应用运行时使用的 PostgreSQL 连接串；Vercel 建议 Transaction Pooler（6543） |
| `DIRECT_URL` | 仅供 `prisma db push` / 迁移使用的连接串；可用 Session Pooler（5432） |

Supabase 注意：

- 直连地址 `db.<ref>.supabase.co:5432` 可能只有 IPv6；很多国内网络无法访问。
- 改用 **Session Pooler**（用户名形如 `postgres.<project-ref>`，端口 5432）即可走 IPv4。
- 生产环境推荐：
  - `DATABASE_URL`：Transaction Pooler，6543，带 `?pgbouncer=true&connection_limit=1`
  - `DIRECT_URL`：Session Pooler 或直连，5432

### 4.2 登录与 Cron

| 变量 | 说明 |
| --- | --- |
| `APP_ACCESS_PIN` | 单用户登录 PIN，至少 6 位；修改后旧登录会失效 |
| `CRON_SECRET` | Cron 鉴权密钥，建议 32 位以上随机字符串 |
| `APP_TIMEZONE` | 默认 `Asia/Shanghai` |
| `APP_URL` | 正式访问地址，用于推送里的跳转链接；本地是 `http://localhost:3000` |

### 4.3 AI

| 变量 | 说明 |
| --- | --- |
| `AI_PROVIDER` | 默认 `openrouter` |
| `OPENROUTER_API_KEY` | OpenRouter 密钥 |
| `OPENROUTER_BASE_URL` | 默认 `https://openrouter.ai/api/v1` |
| `OPENROUTER_MODEL` | 当前默认 `google/gemma-4-26b-a4b-it`，需要支持图片和结构化输出 |

模型 ID 会随供应商上下架变化。更换模型时，请确认它支持图片输入（截图识别）和结构化输出（AI 顾问）。

### 4.4 推送通道

至少配置一个：

| 变量 | 通道 |
| --- | --- |
| `PUSHPLUS_TOKEN` | 微信 PushPlus |
| `SERVERCHAN_KEY` | 微信 Server酱 |
| `FEISHU_WEBHOOK_URL` | 飞书群机器人 |
| `NTFY_TOPIC` / `NTFY_BASE_URL` | ntfy 推送 |
| `RESEND_API_KEY` / `ALERT_EMAIL_TO` / `RESEND_FROM` | Resend 邮件 |

配置后可在「设置 → 提醒通道」点击「发送测试推送」验证。

---

## 5. 部署到 Vercel

### 5.1 推送到 GitHub

当前工作目录不一定是 Git 仓库，首次部署需要：

```bash
git init
git add .
git commit -m "chore: initial cangshu plan"
git remote add origin <your-repo-url>
git push -u origin main
```

`.env`、`.next`、`node_modules`、`.tools`、`.tmp` 已在 `.gitignore` 中忽略。

### 5.2 导入 Vercel

1. Vercel → Add New → Project → 导入 GitHub 仓库。
2. Framework Preset 选择 Next.js。
3. Build Command 使用默认 `npm run build`。
4. Install Command 使用默认 `npm install`（会执行 Prisma 相关 postinstall）。

### 5.3 配置生产环境变量

在 Vercel Project Settings → Environment Variables 填入：

- `DATABASE_URL`
- `DIRECT_URL`
- `APP_ACCESS_PIN`
- `CRON_SECRET`
- `APP_TIMEZONE`
- `APP_URL`
- `OPENROUTER_API_KEY`
- `OPENROUTER_BASE_URL`
- `OPENROUTER_MODEL`
- `PUSHPLUS_TOKEN`（或你实际使用的其他推送通道变量）

部署完成后，把 `APP_URL` 改成正式域名（如 `https://cangshu.example.com` 或 `https://xxx.vercel.app`），再触发一次 Redeploy。否则推送里的「打开记一笔」链接仍然指向 localhost。

### 5.4 初始化生产数据库

本地已经执行过 `db:push` 和 `db:seed` 的话，生产库通常已经就绪。首次换库时执行：

```bash
npm run db:push
npm run db:seed
```

本地 `.env` 指生产库时请特别小心：`db:push` 会直接改数据库结构。

### 5.5 Cron

`vercel.json` 已配置：

```json
{
  "crons": [
    {
      "path": "/api/cron/payday-reminder",
      "schedule": "0 1 * * *"
    }
  ]
}
```

即每天 UTC 01:00（北京时间 09:00）检查：

- 今天是否是发薪日，且本月还没记录快照；
- 是否有保险在 15 天内到期且今年未提醒。

`/api/cron/*` 不依赖登录 Cookie，而是校验：

```http
Authorization: Bearer <CRON_SECRET>
```

Vercel Cron 会在配置了 `CRON_SECRET` 时按该约定调用路由。若定时任务没有触发，先检查 Vercel Cron 日志和这个环境变量。

---

## 6. 安卓 PWA 安装

1. 用安卓 Chrome 或 Edge 打开正式地址。
2. 输入 PIN 登录。
3. 浏览器菜单选择「添加到主屏幕 / 安装应用」。
4. 从桌面图标打开，应进入全屏 standalone 模式。
5. 测试：总览、底部 5 个 Tab、防窥模式、记一笔、推送测试。

PWA 需要 HTTPS；Vercel 默认提供。目前项目有 manifest 和图标，尚未加入 Service Worker 离线缓存。

---

## 7. 日常使用流程

1. **设置**：确认四类目标比例、每月可投资金额、应急金目标、发薪日。
2. **记一笔**：发薪日后更新各平台市值和本月新增投入；汇率可自动获取或手动修改。
3. **总览**：查看应急金水位、资产占比和「本月该买啥」。
4. **执行打卡**：买入后勾选已执行项，方便复盘纪律。
5. **复盘**：每月看一次曲线和打卡率，不用天天盯盘。
6. **AI 顾问**：需要时生成一份带反方观点的复盘，不自动改任何数据。

首次记录如果已有存量持仓，建议把「本月新增投入」填写为当时的期初总资产；否则首月盈亏会把存量误算成收益。页面和复盘页都有这条提示。

---

## 8. 数据备份与恢复

在「复盘」页底部：

- **导出 CSV**：月度明细，适合表格查看。
- **下载完整备份**：JSON，包含设置、政策版本、快照、建议、打卡、QDII、汇率缓存、保险提醒、AI 日志和通知日志。
- **从备份恢复**：会弹窗确认，使用数据库事务覆盖当前全部数据；恢复前建议先下载一份备份。

---

## 9. 安全注意事项

- `.env` 已被 gitignore，严禁提交真实密钥、PIN、数据库密码或持仓数据。
- 数据库密码、OpenRouter Key、PushPlus Token 等如果曾在聊天/截图中出现，建议轮换后更新 `.env`。
- 单用户 PIN 登录适合个人使用；如需公网长期暴露，建议再加限流或 Vercel Firewall。
- 修改 `APP_ACCESS_PIN` 后，旧登录 Cookie 自动失效。
- AI 只读取确定性结果，不会直接修改政策、快照或持仓；AI 建议不构成投资建议。

---

## 10. 已知限制

- 单用户、单实例设计，没有多用户和权限系统。
- 汇率来自 `open.er-api.com`，国内网络可能不稳定；已支持缓存、参考值和手动修正。
- QDII 溢价依赖腾讯公开行情的 IOPV 字段，字段或接口变化时需换源或手动修正。
- OpenRouter 模型会下架/更名；当前默认模型可能随时间失效，需在设置页或环境变量切换。
- Modified Dietz 首月从 0 起点计算；从存量开始时，首次「新增投入」建议填期初总资产。
- 保险提醒目前支持新增/删除，修改需删除后重新添加。
- Vercel Hobby 计划 Cron 每天一次；如需更频繁提醒需升级计划或改用外部调度。
- 目前没有 Service Worker 离线缓存。

---

## 11. 常见问题

### `TS7016` / `@prisma/client/default.d.ts` 缺失

项目 `postinstall` 已包含修复脚本：

```bash
npm run postinstall
```

### Windows 构建出现 `next-swc... is not a valid Win32 application`

Next.js 会自动回退 WASM，构建通常仍可成功。若失败，重新执行：

```bash
npm install
npm run build
```

### 数据库报 `P1001`

- 检查 `DATABASE_URL` / `DIRECT_URL` 是否正确；
- Supabase 直连 IPv6 不通时，改用 Session Pooler（5432）；
- 确认 Supabase 项目没有被暂停。

### 推送测试失败

- 检查对应通道 Token 是否填写；
- PushPlus 返回非 200 时，检查 Token 是否有效、是否被限流；
- 先在设置页点击「发送测试推送」，再去检查 Vercel Cron 日志。

### AI 识别/顾问失败

- 检查 `OPENROUTER_API_KEY` 和 `OPENROUTER_MODEL`；
- 模型可能已下架，换一个支持图片/结构化输出的模型；
- 失败不会修改任何数据。

---

## 12. 目录结构

```text
src/app/                 页面与 Route Handlers
  (app)/                 登录后的应用页面：总览、记一笔、工具、复盘、AI、设置
  api/                   鉴权、快照、政策、设置、保险、行情、AI、备份、Cron
src/components/          UI 组件（看板、表单、图表、设置、工具）
src/lib/finance/         纯函数金融引擎（整数分 / 整数 bp）
src/lib/plan/            月度建议草稿与幂等生成
src/lib/market/          汇率与 QDII 行情
src/lib/ai/              Zod Schema 与 AI 调用
src/lib/notify/          推送适配器与提醒日期计算
prisma/schema.prisma     数据模型
prisma/seed.ts           幂等种子数据
plan/                    任务清单与验收用例
docs/                    产品、领域逻辑、架构、AI 规范
scripts/                 Prisma 类型修复等辅助脚本
vercel.json              Cron 配置
```

---

## 13. 免责声明

本项目用于个人资产配置记录与纪律复盘，不构成投资建议。所有行情、汇率和 AI 输出都可能存在延迟、错误或模型幻觉；执行任何交易前请自行核对，并独立承担风险。
