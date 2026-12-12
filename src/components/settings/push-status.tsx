import type { PushChannelStatus } from "@/lib/settings/types";

import { cardClass, helperClass } from "./form-ui";

export function PushStatus({
  channels,
}: {
  channels: PushChannelStatus[];
}) {
  return (
    <section className={cardClass}>
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">提醒通道</h2>
        <p className={helperClass}>
          这些通道在部署平台的环境变量里设置，页面只显示是否已经配置，不会显示密钥内容。
        </p>
      </div>

      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {channels.map((channel) => (
          <li
            key={channel.key}
            className="flex items-center justify-between rounded-lg bg-secondary px-3 py-2 text-sm"
          >
            <span>{channel.label}</span>
            <span
              className={`rounded-full px-2 py-0.5 text-xs ${
                channel.configured
                  ? "bg-background text-primary"
                  : "bg-background text-muted-foreground"
              }`}
            >
              {channel.configured ? "已配置" : "未配置"}
            </span>
          </li>
        ))}
      </ul>

      <p className="mt-3 text-xs text-muted-foreground">
        至少配置一个通道即可。首次使用前，可以在部署平台填写后再发送测试提醒。
      </p>
    </section>
  );
}
