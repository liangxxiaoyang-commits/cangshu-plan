import Link from "next/link";

import {
  AllocationDonut,
  type AllocationSlice,
} from "@/components/dashboard/allocation-donut";
import {
  RecommendationChecklist,
  type RecommendationChecklistItem,
} from "@/components/dashboard/recommendation-checklist";
import { Money } from "@/components/money";
import {
  CATEGORY_KEYS,
  CATEGORY_LABELS,
} from "@/lib/finance/rebalance";
import {
  getHighPremiumItems,
  loadQdiiBoard,
} from "@/lib/market/qdii-fetcher";
import {
  loadDashboardData,
  type DashboardState,
} from "@/lib/plan/monthly";

export const dynamic = "force-dynamic";

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: process.env.APP_TIMEZONE ?? "Asia/Shanghai",
  }).format(date);
}

function formatQdiiTime(value: string | null): string {
  if (!value) return "未更新";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "未更新";
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: process.env.APP_TIMEZONE ?? "Asia/Shanghai",
  }).format(date);
}

function formatQdiiPremium(bp: number | null): string {
  return bp === null ? "待更新" : `${(bp / 100).toFixed(2)}%`;
}

function SetupCard({
  title,
  description,
  href,
  cta,
}: {
  title: string;
  description: string;
  href: string;
  cta: string;
}) {
  return (
    <div className="rounded-2xl border bg-card p-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">
        {description}
      </p>
      <Link
        href={href}
        className="mt-4 inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:opacity-90"
      >
        {cta}
      </Link>
    </div>
  );
}

function NotReady({
  data,
}: {
  data: Exclude<DashboardState, { status: "READY" }>;
}) {
  if (data.status === "NEEDS_SETTINGS") {
    return (
      <SetupCard
        title="还没有默认设置"
        description="请先在设置页保存月度可投资金额、应急金目标月数与发薪日。"
        href="/settings"
        cta="去设置"
      />
    );
  }

  if (data.status === "NEEDS_POLICY") {
    return (
      <SetupCard
        title="还没有生效的政策版本"
        description="请先创建初始配置政策（现金/固收/权益/黄金，合计 10000 bp）。"
        href="/settings"
        cta="去创建政策"
      />
    );
  }

  if (data.status === "NEEDS_SNAPSHOT") {
    return (
      <SetupCard
        title="还没有月度快照"
        description="记录一次本月各大类市值与新增投入后，这里会生成应急金水位、资产占比和「本月该买啥」。"
        href="/record"
        cta="去记一笔"
      />
    );
  }

  return (
    <div className="rounded-2xl border border-destructive/40 bg-card p-6">
      <h2 className="text-lg font-semibold text-destructive">
        数据配置有问题
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        {data.message}
      </p>
      <Link
        href="/settings"
        className="mt-4 inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground"
      >
        检查设置
      </Link>
    </div>
  );
}

export default async function HomePage() {
  const [data, qdiiBoard] = await Promise.all([
    loadDashboardData(),
    loadQdiiBoard({ refresh: true }).catch(() => []),
  ]);
  const highPremium = getHighPremiumItems(qdiiBoard);

  if (data.status !== "READY") {
    return (
      <div className="space-y-6">
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">总览</p>
          <h1 className="text-3xl font-semibold tracking-tight">
            本月配置驾驶舱
          </h1>
        </div>
        <NotReady data={data} />
      </div>
    );
  }

  const {
    settings,
    snapshot,
    computed,
    recommendation,
    categoryValues,
    cashMonthsTenths,
    cashCapFen,
    totalValueFen,
    cashGapFen,
  } = data;

  const targetMonths = settings.emergencyTargetMonth;
  const cashMonths = cashMonthsTenths / 10;
  const cashPercent =
    targetMonths > 0
      ? Math.min(100, Math.round((cashMonths / targetMonths) * 100))
      : 0;
  const cashReached = targetMonths > 0 && cashMonths >= targetMonths;

  const allocationSlices: AllocationSlice[] = CATEGORY_KEYS.map(
    (categoryKey) => ({
      categoryKey,
      label: CATEGORY_LABELS[categoryKey],
      valueBp:
        computed.items.find(
          (item) => item.categoryKey === categoryKey,
        )?.actualBp ?? 0,
    }),
  );

  const buyItems = (
    (recommendation?.items ?? []) as RecommendationChecklistItem[]
  ).filter((item) => item.suggestedFen > 0);

  const warnings = computed.warnings.filter(
    (warning) =>
      warning.includes("超配") ||
      warning.includes("低配") ||
      warning.includes("最小交易额"),
  );

  const hasContribution = snapshot.newContributionFen > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">总览</p>
          <h1 className="text-3xl font-semibold tracking-tight">
            本月配置驾驶舱
          </h1>
          <p className="text-sm text-muted-foreground">
            {snapshot.monthKey} 快照 · 更新于{" "}
            {formatDate(snapshot.recordedAt)}
          </p>
        </div>
        <Link
          href="/record"
          className="inline-flex h-9 items-center rounded-lg border bg-card px-4 text-sm font-medium transition hover:bg-secondary"
        >
          更新本月快照
        </Link>
      </div>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border bg-card p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm text-muted-foreground">
                应急金水位
              </p>
              <p className="mt-2 text-3xl font-semibold tracking-tight">
                {cashMonths.toFixed(1)}
                <span className="ml-1 text-sm font-normal text-muted-foreground">
                  / {targetMonths.toFixed(1)} 个月
                </span>
              </p>
            </div>
            <span
              className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                cashReached
                  ? "bg-secondary text-primary"
                  : "bg-secondary text-muted-foreground"
              }`}
            >
              {cashReached ? "已达标" : "未达标"}
            </span>
          </div>

          <div className="mt-5 h-2.5 overflow-hidden rounded-full bg-secondary">
            <div
              className={`h-full rounded-full ${
                cashReached ? "bg-primary" : "bg-accent"
              }`}
              style={{ width: `${cashPercent}%` }}
            />
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>
              当前 <Money fen={categoryValues.cash} />
            </span>
            <span>
              封顶 <Money fen={cashCapFen} />
            </span>
          </div>

          <p className="mt-3 text-xs leading-5 text-muted-foreground">
            {cashGapFen > 0 ? (
              <>
                距离封顶还差 <Money fen={cashGapFen} />
                ，本月新增投入会优先补足。
              </>
            ) : (
              "应急金已达封顶，后续新增资金将配置到非现金资产。"
            )}
          </p>
        </div>

        <div className="rounded-2xl border bg-card p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm text-muted-foreground">总资产</p>
              <p className="mt-2 text-3xl font-semibold tracking-tight">
                <Money fen={totalValueFen} />
              </p>
            </div>
            <span className="rounded-full bg-secondary px-2.5 py-1 text-xs text-muted-foreground">
              4 大类
            </span>
          </div>

          <div className="mt-4">
            <AllocationDonut slices={allocationSlices} />
          </div>
        </div>
      </section>

      <section className="rounded-2xl border bg-card p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm text-muted-foreground">
              本月该买啥
            </p>
            <h2 className="mt-1 text-xl font-semibold tracking-tight">
              {hasContribution
                ? (recommendation?.summary ?? "建议生成失败")
                : "本月还未录入新增投入"}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {snapshot.monthKey} · 新增投入{" "}
              <Money fen={snapshot.newContributionFen} /> · 建议金额{" "}
              <Money
                fen={buyItems.reduce(
                  (sum, item) => sum + item.suggestedFen,
                  0,
                )}
              />
            </p>
          </div>
          <span className="rounded-full bg-secondary px-3 py-1 text-xs text-muted-foreground">
            缺口优先 · 只买不卖
          </span>
        </div>

        {highPremium.length > 0 ? (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800">
            <p className="font-medium">QDII 高溢价提醒</p>
            <ul className="mt-1 space-y-1">
              {highPremium.map((item) => (
                <li key={item.id}>
                  {item.name}（{item.code}）溢价{" "}
                  {formatQdiiPremium(item.premiumBp)}
                  ，建议改用场外联接基金分批申购，避免追高。
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {warnings.length > 0 ? (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800">
            <ul className="space-y-1">
              {warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="mt-5">
          {!hasContribution ? (
            <div className="rounded-xl border border-dashed p-5 text-sm leading-6 text-muted-foreground">
              本月新增投入为 0，暂不生成买入清单。先到「记一笔」录入本月快照与新增投入。
              <div className="mt-3">
                <Link
                  href="/record"
                  className="text-sm font-medium text-primary underline-offset-4 hover:underline"
                >
                  去记一笔 →
                </Link>
              </div>
            </div>
          ) : buyItems.length > 0 ? (
            <RecommendationChecklist items={buyItems} />
          ) : (
            <div className="rounded-xl border border-dashed p-5 text-sm text-muted-foreground">
              本月没有需要买入的类别，保持持有即可。
            </div>
          )}
        </div>

        <p className="mt-5 text-xs leading-5 text-muted-foreground">
          建议按固定规则自动生成，执行后请勾选打卡。
        </p>
      </section>

      <section className="rounded-2xl border bg-card p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">QDII 溢价看板</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              看着溢价买入容易追高；数据超过 72 小时会标记过期。
            </p>
          </div>
          <Link
            href="/market"
            className="text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            查看与手动修正
          </Link>
        </div>

        {qdiiBoard.length > 0 ? (
          <div className="mt-4 grid gap-2 sm:grid-cols-3">
            {qdiiBoard.map((item) => {
              const high =
                !item.stale &&
                item.premiumBp !== null &&
                item.premiumBp >= 300;

              return (
                <div
                  key={item.id}
                  className="rounded-xl bg-secondary p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium">{item.name}</p>
                    <span className="text-xs text-muted-foreground">
                      {item.code}
                    </span>
                  </div>
                  <p
                    className={`mt-2 text-lg font-semibold ${
                      high ? "text-amber-700" : "text-foreground"
                    }`}
                  >
                    {formatQdiiPremium(item.premiumBp)}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {item.stale
                      ? "数据已过期"
                      : `更新于 ${formatQdiiTime(item.dataAsof)}`}
                  </p>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="mt-4 rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
            暂无 QDII 监控项。
          </p>
        )}
      </section>
    </div>
  );
}
