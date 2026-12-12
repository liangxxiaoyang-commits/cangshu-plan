import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const DEFAULT_TARGETS = {
  cash: 1_500,
  fixed_income: 3_500,
  global_equity: 3_500,
  gold: 1_500,
} as const;

const DEFAULT_QDII_WATCH_ITEMS = [
  { code: "513100", name: "纳指ETF", categoryKey: "global_equity" },
  { code: "513500", name: "标普500ETF", categoryKey: "global_equity" },
  { code: "518880", name: "黄金ETF", categoryKey: "gold" },
] as const;

async function main() {
  await prisma.userSettings.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      monthlyBudgetFen: 500_000,
      monthlyExpenseFen: 500_000,
      emergencyTargetMonth: 6,
      emergencyMode: "PROPORTIONAL",
      cashOverflowStrategy: "PROPORTIONAL",
      minTradeFen: 10_000,
      paydayOfMonth: 10,
      riskMaxDrawdownBp: 1_500,
      aiProvider: "openrouter",
      aiModel: "google/gemma-4-26b-a4b-it",
    },
  });

  await prisma.policyVersion.upsert({
    where: { id: "seed-policy-v1" },
    update: {},
    create: {
      id: "seed-policy-v1",
      reason: "初始配置",
      targetsBpJson: JSON.stringify(DEFAULT_TARGETS),
      warnBandBp: 500,
      rebalanceBandBp: 1_000,
      isActive: true,
    },
  });

  for (const item of DEFAULT_QDII_WATCH_ITEMS) {
    await prisma.qdiiWatchItem.upsert({
      where: { code: item.code },
      update: {},
      create: {
        code: item.code,
        name: item.name,
        categoryKey: item.categoryKey,
        sourceType: "AUTO",
      },
    });
  }

  const [settingsCount, policyCount, qdiiCount] = await Promise.all([
    prisma.userSettings.count(),
    prisma.policyVersion.count(),
    prisma.qdiiWatchItem.count(),
  ]);

  console.log(
    `Seed completed: userSettings=${settingsCount}, policyVersions=${policyCount}, qdiiWatchItems=${qdiiCount}`,
  );
}

main()
  .catch((error: unknown) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
