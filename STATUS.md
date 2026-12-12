# STATUS.md - 仓鼠计划进度与决策日志

> Agent 每次完成任务后必须更新本文件。遇到需求模糊点时，先按保守方案实现，并登记在「待用户确认事项」中。

## 当前阶段
- **当前里程碑**: Milestone 5 进行中（T5.1 / T5.2 已完成；T5.3 部署需人类操作：GitHub + Vercel + 安卓真机）；Milestone 0-4 已完成
- **最近一次验收通过**: 2026-12-13 `typecheck` 通过（0 错误）；`test` 82/82 通过（13 个测试文件）；`next build` 通过；PushPlus 测试推送、Cron 保险提醒发送与去重验证通过；T5.1 AI 诊断真实调用通过并已清理测试数据；T4.3 复盘/备份恢复、T4.2 工具箱、T4.1 QDII、T3.3 截图识别、T3.2 录一笔验证通过
- **核心测试命令**: `npm run typecheck && npm run test`

## 环境备注（2026-12-12）
- OpenCode 用户 PATH 曾残留 `F:\Microsoft VS Code\bin`（F: 盘当前不可访问），导致 `rg` / `pwsh` / `az` 查找抛 `EUNKNOWN`，文件搜索与 shell 工具被禁用。
- 已备份并移除该失效 PATH 项（备份：`.tmp/user-path-backup.txt`）；系统 PATH 未发现该项。
- 已下载便携 Node v22.24.0 到 `.tools/node`（已 gitignore），npm 10.9.9；项目命令通过该路径执行。
- 已将 ripgrep 15.2.0 复制到 `C:\Users\lxy545\.cargo\bin\rg.exe` 作为可用 rg。
- 已确认完全退出并重开 OpenCode 后 `glob`/`grep`/`shell` 恢复正常（2026-12-12）；旧 PATH 由后台服务进程持有，重启前会持续报 `EUNKNOWN ... F:\Microsoft VS Code\bin\rg.exe`。
- 已核对：2026-12-13 T5.2 完成后 `tsc --noEmit` 无报错；13 个测试文件、82 个用例全部通过；`next build` 成功（Next 的 SWC 原生模块报 `not a valid Win32 application`，已自动回退 WASM，不影响构建成功）。
- Supabase 直连 `db.pzkpweeezygloourbuze.supabase.co:5432` 仅有 IPv6（AAAA），本机 IPv4/Clash 环境不可达；已改用东京 **Session Pooler** `aws-1-ap-northeast-1.pooler.supabase.com:5432`（用户名 `postgres.pzkpweeezygloourbuze`），`DATABASE_URL` 与 `DIRECT_URL` 当前均指向该 Session Pooler。
- `.env` 已创建并写入数据库连接串（已被 `.gitignore` 忽略，不会提交）；数据库密码已在对话中出现，建议在 Supabase 控制台轮换后更新 `.env`。
- Prisma 6.19.3 本机安装缺少 `@prisma/client/default.d.ts`，已通过根 `postinstall` 脚本 `scripts/ensure-prisma-client-dts.cjs` 自动修复，避免 `npm install` 后 typecheck 再次报 TS7016/TS2305。
- `.env` 已补 `APP_ACCESS_PIN`（6 位）与 `CRON_SECRET`（32 字节随机 hex），并配置 OpenRouter Key；OpenRouter `/api/v1/key` 验证有效（周额度 50 USD）。密钥均只在本地 `.env`，请勿提交。
- T2.1 冒烟测试（`next start` + HTTP）：未登录 `/` → 307 `/login?from=%2F`；登录 → 200 且 Cookie 带 `HttpOnly; Secure; SameSite=lax`；带 Cookie 首页 → 200；错误 PIN → 401；篡改 Cookie → 307；`/api/auth/logout` → 200。
- T2.3 端到端验证使用临时演示快照（`note=DEMO_FIXTURE`）：应急金 3.0/6.0 个月、总资产 ¥100,000.00、3 项买入建议；勾选应急金后数据库状态为 `CONFIRMED`；刷新后 `recommendations=1`（digest 幂等）；验证后已删除演示快照与建议（当前 snapshots=0 / recommendations=0）。
- 隐私修复：建议摘要与理由不再包含具体金额，金额统一由 `<Money>` 渲染；防窥模式在首帧/`localStorage` 未读取前默认脱敏，避免刷新闪露真实金额。
- T2.4 浏览器实测：设置保存成功；目标比例保存为第 2 版后当前生效更新；保险提醒新增/删除正常；测试政策与保险提醒已清理，原第 1 版政策恢复生效。
- 按方案 2 将设置指纹（应急金模式、货基溢出策略、封顶金额、最小交易额）纳入 digest：修改这些设置后会生成新建议，旧建议保留，打卡记录不丢失。UI 中的 `bp` 已改为百分比，任务编号和英文选项代码不再显示。
- T3.1/T3.2 浏览器实测：`/record` 可复制上次持仓、多币种录入、手动更新汇率；保存 2026-12 测试快照（现金 15,000 元、新增投入 5,000 元）后首页生成建议；测试快照、建议与汇率缓存已删除（当前 snapshots=0 / recommendations=0 / exchangeRateCache=0）。
- 录一笔验证中发现并修复：现金“超配但仍补应急金”的提示矛盾；小额偏离显示为 `-0.0%`；分配后略高于目标的项仍显示“低于目标”；首页提示过滤漏掉新的口语化文案。
- OpenRouter 原默认模型 `google/gemini-2.5-flash` 已下架；已切换到当前可用的视觉模型 `google/gemma-4-26b-a4b-it`（支持图片与结构化输出），同步更新 `.env`、seed 默认值、设置数据与文档。
- T3.3 真实测试：上传 4 条持仓的测试截图，AI 返回 4 条高置信度结果，名称/类别/金额全部正确（货币基金 10000、中短债 20000、纳指100联接 15000、黄金ETF联接 5000）；确认后仅填入表单，未保存数据库。当前 snapshots=0 / recommendations=0，汇率缓存保留最新数据。
- T4.1 真实行情验证：腾讯行情 513100 溢价 18.51%、513500 13.11%、518880 -0.25%；首页高溢价预警正常；手动修正后已恢复自动行情，测试快照已清理。
- T4.2 浏览器验证：示例组合 100,000 元，默认权益 -30% / 黄金 -15% / 债券 -3% 时总回撤 -13.80%、亏损 -13,800 元；年终奖 50,000 元分 3 个月为 16,666.68 / 16,666.66 / 16,666.66，分 6 个月为 8,333.35 / 8,333.33×5；页面无数据库写入。
- T4.3 浏览器验证：3 个月测试快照（2026-10/11/12）显示双曲线、占比图、月度明细；备份包含 3 条快照/3 条建议，恢复后仍为 3 条；CSV 按钮可用；验证后测试快照与建议已删除（当前 snapshots=0 / recommendations=0）。
- T5.1 真实 AI 诊断：测试快照（总资产 10 万、应急金 3/6 个月、纳指 ETF 溢价 18.51%）生成健康分 85、3 条带反方观点/失效条件的行动、QDII 与应急金风险提醒；输出无具体金额；AI 日志与测试快照已清理。
- T5.2 真实推送：PushPlus 设置页测试消息发送成功；Cron 正确鉴权（错误凭证 401），保险提醒发送成功并写入 NotificationLog，第二次调用正确跳过；测试保险提醒与通知日志已清理。
- 新增 `.env` `APP_URL`（当前 `http://localhost:3000`）用于推送跳转链接；部署 Vercel 时需改成正式域名。

## 变更日志
- `v2.0-init`: 完成 v2.0 规范融合（整数分/bp、政策版本化、建议幂等快照、AI 反方观点护栏、数据过期保护、安卓推送通道及 5 项实用功能）。
- `2026-12-12`: 项目名统一为「仓鼠计划」（AGENTS.md / docs / plan / STATUS 标题同步）。
- `2026-12-12`: 初始化 Next.js 15 + TypeScript strict + Tailwind 3 + shadcn 配置 + Vitest；创建 `.env.example`；添加 `prisma/schema.prisma`（2026-12-12 已 push 到 Supabase）。
- `2026-12-12`: 完成 T1.1 增量再平衡引擎：`src/lib/finance/rebalance.ts`（校验、应急金封顶、缺口优先、最大余数分配、10 元取整、最小交易额归并、偏离分级）与 `src/lib/finance/digest.ts`（sha256 幂等指纹）；新增 27 个 Vitest 用例，覆盖验收用例 1-6 与空仓、100% 现金、尾差、归并等边界。T1.1 完成时 `test` 29/29；T5.2 完成后最终 82/82 通过。
- `2026-12-12`: 按用户确认调整 T1.1 口径：非现金偏离度改用 `effectiveBp` 归一化基准，新增 `basisBp` 字段（`actualBp` 继续保留总资产占比供图表使用）；最小交易额归并覆盖现金大类，并入现金时受 `cashCapFen` 封顶约束。
- `2026-12-12`: 完成 T1.2：新增 `fx.ts`（多币种整数折算）、`staleness.ts`（48h/72h 过期保护）、`returns.ts`（Modified Dietz 简化版）、`stress-test.ts`（组合压力测试）、`lump-sum.ts`（年终奖分批，尾差入首月）；抽取共享 `errors.ts`；新增 23 个 Vitest 用例，T1.3 验收用例 1-8 的单元测试全部通过。
- `2026-12-12`: 完成 T0.4：Supabase PostgreSQL 通过东京 Session Pooler 接通，`prisma db push` 成功；新增 `prisma/seed.ts`（默认设置、初始政策版本 1500/3500/3500/1500 bp、3 个 QDII 监控项），重复执行保持幂等；新增 Prisma 类型文件 postinstall 兜底脚本。
- `2026-12-12`: 完成 T0.3 环境变量与 T2.1/T2.2：OpenRouter Key 验证有效；生成 `APP_ACCESS_PIN` / `CRON_SECRET`；实现 HMAC 会话 Cookie、PIN 登录/登出、Middleware 保护；新增响应式 AppShell（桌面侧栏 + 安卓底部 5 Tab）、全局防窥模式、PWA manifest 与图标；`next build` 与登录冒烟测试通过；浏览器实测 PIN 登录、首页渲染与防窥切换（金额变 `****`）正常。
- `2026-12-13`: 完成 T2.3 总览看板：新增 Prisma 数据加载器、`draft.ts` 建议草稿、digest 幂等 `Recommendation` 生成、Recharts 资产占比环形图、应急金水位条、「本月该买啥」卡片与打卡 PATCH 接口；修复摘要/理由金额泄露与首帧防窥闪露；新增 6 个草稿测试，当前 61/61 通过，`next build` 通过。
- `2026-12-13`: 完成方案 2 与 T2.4 设置页：digest 加入设置指纹；新增设置/政策/保险接口与设置页（目标比例百分比、合计 100% 校验、新版本留痕、应急金/发薪日、保险提醒、AI 与推送状态）；新增 7 个输入校验测试；UI 全中文、金额与比例用百分比展示，不再暴露 `bp`/`STRICT` 等代码；当前 69/69 通过，`next build` 通过。
- `2026-12-13`: 完成 T3.1/T3.2：新增汇率服务（3 秒超时、48 小时缓存、缓存/参考值降级、手动覆写）、`/api/market/fx`、`/record` 快照表单与 `/api/snapshots`；多币种按整数分折算，保存后触发 digest 幂等建议。录一笔端到端验证通过，测试数据已清理。
- `2026-12-13`: 完成 T3.3 截图识别：新增 Zod 结构化 Schema、OpenRouter 多模态接口（Zod 校验、2MB/3 张限制）、前端图片压缩与可编辑核对弹窗（低置信度标黄）、确认后仅填入表单；真实测试图 4 条持仓全部识别正确；当前 73/73 测试通过。
- `2026-12-13`: 完成 T4.1 QDII 溢价监控：腾讯行情解析（价格 / IOPV / 行情时间）、3 秒超时、10 分钟刷新节流、72 小时过期保护、`/market` 看板与手动修正、首页 3% 高溢价预警；真实行情 513100 溢价 18.51%、513500 13.11%、518880 -0.25%，验证后测试快照已清理。
- `2026-12-13`: 完成 T4.2 工具箱：压力测试模拟器（示例/最新快照、权益/黄金/债券滑块、按类别影响与总回撤）与年终奖分批计算器（1/3/6/12 个月、尾差入首月）；修复负数金额显示为 `-¥`；浏览器验证默认回撤 -13.80%、5 万/3 个月 16,666.68 + 16,666.66×2、6 个月拆分正确。
- `2026-12-13`: 完成 T4.3 复盘页：总资产/累计本金双曲线、资产占比堆叠面积图、月度明细与打卡率、CSV 导出、完整 JSON 备份与恢复（事务覆盖、政策序号重置）；用 3 个月测试快照验证并完成备份→恢复闭环，测试数据已清理。
- `2026-12-13`: 完成 T5.1 AI 配置顾问：确定性上下文（配置偏离/应急金/QDII/近月收益）→ Zod 结构化诊断（健康分、默认立场、最多 4 条行动、反方观点、失效条件、风险提醒、心态提示）；保存历史日志；真实诊断健康分 85、无具体金额输出，测试数据已清理。
- `2026-12-13`: 完成 T5.2 推送：NotificationLog 去重表、PushPlus/Server酱/飞书/ntfy/Resend 适配器、3 秒超时、`/api/cron/payday-reminder`（发薪日 + 保险到期前 15 天）与 `vercel.json` 每日 01:00 UTC 定时；设置页测试推送按钮；PushPlus 真实发送成功，Cron 保险提醒发送与第二次去重跳过验证通过。
- `2026-12-13`: 编写 `README.md` 部署指南：本地运行、环境变量、Supabase Pooler、Vercel + Cron、PushPlus、安卓 PWA、备份恢复、安全提醒与常见问题；T5.3 剩余 GitHub 推送、Vercel 部署和安卓真机安装需人类操作。

## 待用户确认事项（保守默认值）
1. 应急金未满前默认模式：`PROPORTIONAL`（按比例同步补应急金与定投），可在设置页切换为 `STRICT`（应急金未满前不生成买入建议）。
2. 默认再平衡偏离警告阈值：`500 bp`（±5%），触发卖出再平衡阈值：`1000 bp`（±10%）。
3. 数据过期保护阈值：汇率超过 48 小时、QDII 溢价率超过 3 个交易日未更新时，标记为「数据过期」。
4. Node 运行时当前为项目内便携版 `.tools/node`（v22.24.0）；是否要我另外安装到用户级 PATH（如 `%LOCALAPPDATA%\Programs\nodejs`），便于其他项目复用？
5. AI 接入以 `AGENTS.md` 的「OpenRouter 中转」为准，同时保留 `04_AI_SPECS.md` 的 Gemini 直连作为可选项；默认模型建议 `google/gemini-2.5-flash`，可在设置页切换。
6. 推送通道密钥待补（T5.2）：Server酱 / PushPlus / 飞书 / ntfy / Resend 至少配置一个；不影响当前 Milestone 2。
7. 生产连接池：当前 `DATABASE_URL` 与 `DIRECT_URL` 都使用 Session Pooler（5432）。部署 Vercel 前建议把 `DATABASE_URL` 换成 Transaction Pooler（6543，`?pgbouncer=true&connection_limit=1`），`DIRECT_URL` 保留 Session Pooler 供迁移；需确认后再调整。
8. 登录接口暂未做速率限制；若公网暴露，建议上线前加简单限流（或 Vercel Firewall / Upstash）。
9. PWA 目前只有 manifest + 图标，尚未加 Service Worker 离线缓存；安卓安装与桌面图标建议在真机验收。
10. 安全提醒：数据库密码、OpenRouter Key 和 PushPlus Token 已在对话中出现，建议分别轮换后更新 `.env`；`.env` 已 gitignore。
11. 网络提示：数据库 Session Pooler 为 IPv4，切回普通中国 IP 后不依赖 Clash（实际取决于运营商到 AWS 东京的国际出口）；OpenRouter 在中国大陆直连可能不可达，AI 功能需要代理或兼容中转，`OPENROUTER_BASE_URL` 可切换。
12. 设置页当前限制：保险提醒支持新增/删除，修改需删除后重新添加；政策的高级阈值（偏离提醒/再平衡）暂未开放编辑，沿用旧版本；如需在页面编辑，需确认后再补。
13. 汇率源：当前使用 `open.er-api.com`；在当前网络下有时不可达，已实现 3 秒超时、缓存、参考值降级和手动更新。切回普通中国网络后若仍不稳定，可考虑更换国内汇率源，需确认后调整。
14. AI 模型可用性：OpenRouter 模型会下架/更名；当前默认 `google/gemma-4-26b-a4b-it`（视觉 + 结构化输出）。如后续不可用，可在设置页或 `OPENROUTER_MODEL` 切换；建议优先选支持图片和结构化输出的模型。
15. QDII 行情依赖腾讯公开接口的 IOPV 字段 `[78]`；若接口调整、限流或字段变化，需要换源或使用手动修正。手动修正后该条会变为“手动数据”，自动刷新不会覆盖。
16. 首次记录的期初存量：当前 Modified Dietz 以 0 为起点，首月盈亏会把期初存量算作收益（测试中出现过高收益率）。页面已提示首次“新增投入”建议填写期初总资产；是否需要增加“期初存量”字段或首月特殊处理，待确认。
17. T5.3 部署待人类操作：`README.md` 已就绪；需要创建 GitHub 仓库并推送、在 Vercel 配置环境变量、部署后用正式域名更新 `APP_URL`，最后在安卓 Chrome/Edge 完成 PWA 安装与推送真机验收。
