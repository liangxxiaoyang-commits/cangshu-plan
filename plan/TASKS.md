# plan/TASKS.md - 仓鼠计划原子化执行清单 (v2.0)

> 给 Agent 的规则：按顺序每次只执行 1~2 个任务。每完成一个任务必须跑通 `npm run typecheck && npm run test`，更新本文件勾选 `[x]` 并同步 `STATUS.md`。遇到 `[需人类操作]` 时暂停等待用户回复。

## Milestone 0：脚手架、数据库与基础设施
- [x] **T0.1** 初始化 Next.js 15 (App Router + TS + Tailwind) 项目，安装 `shadcn/ui`、`recharts`、`prisma`、`@prisma/client`、`zod`、`vitest`、`ai`、`@ai-sdk/google`、`@ai-sdk/openai`、`@ai-sdk/anthropic`。（2026-12-12 校验：`package.json` 与 `components.json` 已就绪）
- [x] **T0.2** 生成 `.env.example`（含 `DATABASE_URL`、`APP_ACCESS_PIN`、`AI_PROVIDER`、`GOOGLE_GENERATIVE_AI_API_KEY`、`CRON_SECRET` 及安卓推送通道环境变量 `SERVERCHAN_KEY` / `PUSHPLUS_TOKEN` / `FEISHU_WEBHOOK_URL` / `NTFY_TOPIC` / `RESEND_API_KEY`）。（2026-12-12 校验：`.env.example` 已就绪）
- [x] **T0.3** `[需人类操作]` 引导用户创建免费 Supabase 项目，获取 `DATABASE_URL` 与 AI API Key，填入 `.env`。（2026-12-12：Supabase 已接入；OpenRouter Key 已验证有效；`APP_ACCESS_PIN` 与 `CRON_SECRET` 已生成并写入 `.env`；推送通道密钥留待 T5.2）
- [x] **T0.4** 编写 `prisma/schema.prisma`（严格使用 `Int` 分与 `Int` bp，含 `PolicyVersion`、`Recommendation`、`InsuranceReminder`），执行 `npx prisma db push` 并编写 `prisma/seed.ts` 预置初始政策版本与常用 QDII 监控项。（2026-12-12：`db push` 成功；`prisma/seed.ts` 已执行两次，幂等计数 userSettings=1 / policyVersions=1 / qdiiWatchItems=3）

## Milestone 1：核心金融计算引擎（TDD 先行）
- [x] **T1.1** 实现 `src/lib/finance/rebalance.ts`（整数分/bp 计算、应急金 STRICT/PROPORTIONAL 封顶、缺口优先分配、10元取整、最小交易额归并、偏离度分级、`digest` 幂等指纹）。（2026-12-12：`rebalance.ts` + `digest.ts`，验收用例 1-6 与边界场景共 27 个 Vitest 用例通过；偏离度采用非现金 `effectiveBp` 口径，最小交易额归并覆盖现金且受封顶约束；2026-12-13 按方案 2 将应急金模式/封顶金额/最小交易额等设置指纹加入 digest）
- [x] **T1.2** 实现 `src/lib/finance/returns.ts`、`src/lib/finance/stress-test.ts`、`src/lib/finance/lump-sum.ts`（多币种折算、Modified Dietz 收益率、大跌压力测试、年终奖分批建仓）。（2026-12-12：同时补齐 `fx.ts`、`staleness.ts`，新增 23 个 Vitest 用例）
- [x] **T1.3** 严格按 `plan/ACCEPTANCE_TESTS.md` 编写 Vitest 单元测试，确保所有边界用例 100% 通过。（2026-12-12：验收用例 1-8 已转为单元测试；当前 13 个测试文件 / 82 个用例全部通过（含 T2.1 会话、T2.3 草稿、T2.4 输入校验、T3.3 识别 Schema、T4.1 QDII 解析、T5.1 AI 建议 Schema 与 T5.2 提醒日期测试）；用例 6 的数据库 digest 幂等已在 T2.3 端到端验证，刷新后 recommendations=1；设置指纹已加入 digest）

## Milestone 2：鉴权、安卓 PWA 骨架、防窥模式与核心看板
- [x] **T2.1** 实现单用户 PIN 登录 (`/login`) 与 Middleware 路由保护。（2026-12-12：HMAC-SHA256 会话 Cookie（30 天 HttpOnly）、登录/登出接口、页面与 `/api/*` 保护；冒烟测试 未登录 307 / 登录 200 / 错误 PIN 401 / 篡改 Cookie 307）
- [x] **T2.2** 配置 `app/manifest.ts`、安卓 PWA 图标、响应式布局（桌面左侧栏 + 安卓底部 5 Tab 栏）以及全局「防窥模式」金额脱敏开关。（2026-12-12：桌面侧栏 + 移动底部 5 Tab；PrivacyProvider + localStorage；192/512/maskable/apple 图标；`next build` 通过；浏览器实测 PIN 登录与防窥切换正常）
- [x] **T2.3** 实现「总览首页 (`/`)」：应急金水位条、总资产与占比环形图、**「本月该买啥」决策卡片 + 执行打卡勾选框**。（2026-12-13：Prisma 数据加载 + 幂等建议生成 + Recharts 环形图 + 打卡 PATCH 接口；临时演示数据验证 3.0/6.0 个月、3 项建议、勾选持久化、刷新不重复生成；验证后已删除演示数据）
- [x] **T2.4** 实现「设置页 (`/settings`)」：政策版本化管理（校验总和 `10000 bp` + 必填修改原因）、应急金与发薪日配置、年度保险续保提醒管理、AI 与推送配置。（2026-12-13：四类比例用百分比输入、合计 100% 校验、新版本留痕；设置保存、保险新增/删除、AI 服务商/模型、推送通道状态；浏览器实测通过，测试政策与保险数据已清理）

## Milestone 3：30 秒月度快照 + 截图多模态识别 + 多币种汇率
- [x] **T3.1** 实现汇率获取与缓存服务 (`src/lib/market/fx.ts`)，带 48 小时过期保护 (`fxStale`) 与手动覆写。（2026-12-13：在线汇率 3 秒超时、48 小时缓存、缓存/参考值降级、手动更新接口；`GET/POST /api/market/fx`）
- [x] **T3.2** 实现「记一笔页 (`/record`)」：一键复制上月持仓、多币种实时折算 CNY、提交后自动触发幂等月度建议生成。（2026-12-13：复制上次持仓、多币种表单、汇率手动覆写、`/api/snapshots` 覆盖同月快照并触发建议；浏览器端到端录入验证通过，测试数据已清理）
- [x] **T3.3** 实现截图识别接口 (`POST /api/ai/parse-screenshot`) 与前端核对弹窗（高亮低置信度条目，人工确认后填入表单）。（2026-12-13：Zod 结构化输出、OpenRouter 多模态模型、图片压缩/最多 3 张、可编辑核对弹窗；真实测试图识别出 4 条持仓，名称/类别/金额全部正确，确认后仅填入表单未入库）

## Milestone 4：QDII 监控 + 实用工具箱 + 历史复盘
- [x] **T4.1** 实现 `src/lib/market/qdii-fetcher.ts`（带 3 秒超时降级、72 小时过期保护与手动编辑），溢价率 `>= 300 bp` 时在首页加仓卡片弹出预警。（2026-12-13：腾讯行情解析价格/IOPV/时间、自动刷新 10 分钟节流、`/market` 看板与手动修正、首页高溢价提醒；真实行情 513100 溢价 18.51%、513500 13.11%、518880 -0.25%，测试快照已清理）
- [x] **T4.2** 实现「工具页 (`/tools`)」：交互式**市场大跌压力测试模拟器**（滑块实时算总回撤）与**年终奖/大额资金分批建仓计算器**。（2026-12-13：复用 T1.2 纯函数；滑块实时回撤、按类别影响、示例/最新快照切换、1/3/6/12 个月分批与尾差；浏览器验证 -13.80% 与 5 万/3 个月拆分正确）
- [x] **T4.3** 实现「复盘页 (`/analytics`)」：Recharts 双曲线图（总资产 vs 累计本金）、占比堆叠面积图、月度明细与打卡率表、CSV 导出与 JSON 完整备份/恢复。（2026-12-13：3 个月测试快照验证曲线/明细/打卡率；CSV 导出；完整备份恢复闭环通过；测试数据已清理；补充首次记录期初存量说明）

## Milestone 5：AI 配置顾问 + 安卓发薪日推送 + 上线部署
- [x] **T5.1** 实现 AI 诊断接口 (`POST /api/ai/advise`) 与「AI 顾问页 (`/advisor`)」，完整渲染健康分、默认不操作立场、带**反方观点与失效条件**的行动清单，并保存历史日志。（2026-12-13：Zod 结构化输出、确定性上下文输入、OpenRouter 模型、健康分/行动清单/风险提醒/历史记录；真实诊断健康分 85、无具体金额泄露，测试数据已清理）
- [x] **T5.2** 实现 `GET /api/cron/payday-reminder`、`vercel.json` 定时配置及安卓多通道推送适配器（Server酱/PushPlus/飞书/ntfy/Resend），含发薪日提醒与保险到期前 15 天提醒，并在设置页提供「发送测试推送」按钮。（2026-12-13：PushPlus 真实测试成功；Cron 鉴权、保险提醒发送、NotificationLog 去重验证通过；其他通道适配器已实现但未配置密钥；测试提醒与日志已清理）
- [ ] **T5.3** `[需人类操作]` 编写 `README.md` 一键部署指南，推送至 GitHub 并部署到 Vercel，在安卓 Chrome/Edge 点击「安装应用」完成 PWA 终验。（2026-12-13：`README.md` 已写好，含本地运行、环境变量、Supabase Pooler、Vercel Cron、PushPlus、PWA、备份恢复和故障排查；GitHub 推送、Vercel 部署与安卓真机安装待用户完成）
