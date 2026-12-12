import type { Metadata } from "next";
import Link from "next/link";

import { InsuranceSection } from "@/components/settings/insurance-section";
import { PolicyForm } from "@/components/settings/policy-form";
import { PushStatus } from "@/components/settings/push-status";
import { SettingsForm } from "@/components/settings/settings-form";
import { TestPushButton } from "@/components/settings/test-push-button";
import { loadSettingsData } from "@/lib/settings/load";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "设置",
};

export default async function SettingsPage() {
  const data = await loadSettingsData();

  if (!data) {
    return (
      <div className="rounded-2xl border bg-card p-6">
        <h1 className="text-lg font-semibold">设置数据缺失</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          还没有默认设置。请先完成应用初始化（运行一次数据库种子），再回来配置。
        </p>
        <Link
          href="/"
          className="mt-4 inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground"
        >
          返回总览
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">设置</p>
        <h1 className="text-3xl font-semibold tracking-tight">
          把规则设置好，之后每月只需记一次
        </h1>
        <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
          目标比例、应急金、发薪日、保险提醒和 AI
          配置都保存在你的数据库里。密钥类信息只在部署环境配置，不会显示在页面上。
        </p>
      </div>

      <PolicyForm policy={data.policy} />
      <SettingsForm
        settings={data.settings}
        aiKeys={data.aiKeys}
      />
      <InsuranceSection reminders={data.reminders} />
      <PushStatus channels={data.pushChannels} />
      <TestPushButton />
    </div>
  );
}
