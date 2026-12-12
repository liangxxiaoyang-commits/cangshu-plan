import { prisma } from "@/lib/db/prisma";
import type { CategoryKey } from "@/lib/finance/rebalance";
import { buildCategoryValues } from "@/lib/plan/draft";

export interface ToolsPageData {
  values: Record<CategoryKey, number> | null;
  monthKey: string | null;
}

export async function loadToolsData(): Promise<ToolsPageData> {
  const latest = await prisma.monthlySnapshot.findFirst({
    orderBy: { recordedAt: "desc" },
    include: { items: true },
  });

  if (!latest) {
    return { values: null, monthKey: null };
  }

  try {
    return {
      values: buildCategoryValues(latest.items),
      monthKey: latest.monthKey,
    };
  } catch {
    return { values: null, monthKey: latest.monthKey };
  }
}
