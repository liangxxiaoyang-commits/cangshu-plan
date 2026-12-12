# AGENTS.md - 仓鼠计划 v2.0 开发总控规范

> 本文件同时兼容 **Antigravity** 与 **Codex**（若使用 Claude Code，可复制一份命名为 `CLAUDE.md`）。每次新会话开始前，Agent 必须先阅读本文件与 `STATUS.md`、`plan/TASKS.md`。

## 1. 项目定位
个人自用 / 开源的跨端资产配置驾驶舱（Web + 安卓 PWA）。基于「货币基金封顶 + 债券 + 黄金 + 全球权益（美股宽基/纳指 + 红利）」模型，帮助用户每月发薪日用 30 秒记录月度快照、算出确定性的本月加仓清单，并结合多模态 AI 完成截图录入与带反方观点的配置复盘。

## 2. 强制技术栈（严禁私自更换）
- **框架**: Next.js 15+ (App Router), TypeScript (strict), Tailwind CSS, shadcn/ui
- **图表**: Recharts
- **数据库与 ORM**: PostgreSQL (Supabase) + Prisma ORM
- **AI 接入**:OpenrouterAPI中转 + Zod 结构化输出
- **PWA**: 原生 Next.js `app/manifest.ts` + 安卓 Chrome/Edge 桌面安装优化 + 底部 Tab 导航
- **定时提醒（安卓友好）**: Vercel Cron Jobs + 可配置推送通道（Server酱 / PushPlus 微信推送 / 飞书群机器人 Webhook / ntfy / Resend 邮件）
- **测试**: Vitest（核心金融计算与边界用例必须 100% 覆盖）

## 3. 核心工程铁律（不可违背）
1. **消灭浮点数误差**：
   - 所有金额统一使用 **整数分 (`Int`, 单位: fen)**，100.00 元 = `10000`。
   - 所有配置比例、偏离度、溢价率统一使用 **基点 (`Int`, 单位: bp)**，1% = `100 bp`，配置总和必须严格等于 `10000 bp`。
   - 前端展示时再统一格式化为元或百分比，严禁使用 JS `Float` 累加金额。
2. **数学与 AI 严格分离**：
   - 所有汇率折算、货基封顶、缺口加仓、偏离度、压力测试、年终奖分批、历史收益率必须由 `src/lib/finance/` 下的纯函数计算。
   - **严禁交给大模型心算任何金额或比例**；AI 只能读取确定性计算结果并输出带反方观点的复盘建议，不得直接修改政策、快照或持仓。
3. **建议可复现与幂等**：
   - 相同输入（持仓快照 + 政策版本 + 汇率快照 + 数据截止日）必须生成完全相同的建议，并通过 `digest` 指纹去重，防止重复写入。
4. **先测试后写页面**：
   - 未通过 `plan/ACCEPTANCE_TESTS.md` 对应的全部 Vitest 单元测试前，不得进入前端 UI 开发。
5. **进度同步与保守原则**：
   - 每次只执行 `plan/TASKS.md` 中的 **1~2 个原子任务**。
   - 每个任务结束前必须运行：`npm run typecheck && npm run test`（若涉及构建，加跑 `npm run build`）。
   - 验证通过后，更新 `plan/TASKS.md` 勾选 `[x]` 并在 `STATUS.md` 记录变更摘要与遗留问题。
   - **遇到产品规则不明确时，选择保守方案并在 `STATUS.md` 记录待确认项，严禁自行扩大范围。**
6. **隐私与安全**：
   - 单用户访问通过环境变量 `APP_ACCESS_PIN` + HttpOnly Cookie 校验；`/api/cron/*` 校验 `CRON_SECRET`。
   - 严禁向 Git 提交 `.env`、真实持仓、密钥或个人收入数据。
   - 所有外部接口（汇率、QDII 行情）必须带超时（3s）、时间戳（`dataAsof`）与降级缓存，严禁因外部接口失败导致白屏。
