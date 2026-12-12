export interface NotificationMessage {
  title: string;
  content: string;
}

export interface ChannelResult {
  channel: string;
  label: string;
  ok: boolean;
  error?: string;
}

export interface NotificationResult {
  ok: boolean;
  results: ChannelResult[];
  error?: string;
}

interface Sender {
  channel: string;
  label: string;
  send: (message: NotificationMessage) => Promise<ChannelResult>;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3_000);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
      cache: "no-store",
    });
  } finally {
    clearTimeout(timer);
  }
}

function pushPlusSender(): Sender | null {
  const token = process.env.PUSHPLUS_TOKEN;
  if (!token) return null;

  return {
    channel: "pushplus",
    label: "微信（PushPlus）",
    async send(message) {
      const response = await fetchWithTimeout(
        "https://www.pushplus.plus/send",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            token,
            title: message.title,
            content: message.content,
            template: "txt",
          }),
        },
      );
      const data = (await response.json().catch(() => null)) as {
        code?: number | string;
        msg?: string;
      } | null;

      if (!response.ok || Number(data?.code) !== 200) {
        throw new Error(data?.msg ?? `PushPlus 返回 ${response.status}`);
      }

      return {
        channel: "pushplus",
        label: "微信（PushPlus）",
        ok: true,
      };
    },
  };
}

function serverChanSender(): Sender | null {
  const key = process.env.SERVERCHAN_KEY;
  if (!key) return null;

  return {
    channel: "serverchan",
    label: "微信（Server酱）",
    async send(message) {
      const body = new URLSearchParams({
        title: message.title,
        desp: message.content,
      });
      const response = await fetchWithTimeout(
        `https://sctapi.ftqq.com/${encodeURIComponent(key)}.send`,
        {
          method: "POST",
          headers: {
            "content-type": "application/x-www-form-urlencoded",
          },
          body,
        },
      );
      const data = (await response.json().catch(() => null)) as {
        code?: number;
        message?: string;
        info?: string;
      } | null;

      if (!response.ok || data?.code !== 0) {
        throw new Error(
          data?.message ?? data?.info ?? "Server酱返回异常",
        );
      }

      return {
        channel: "serverchan",
        label: "微信（Server酱）",
        ok: true,
      };
    },
  };
}

function feishuSender(): Sender | null {
  const webhook = process.env.FEISHU_WEBHOOK_URL;
  if (!webhook) return null;

  return {
    channel: "feishu",
    label: "飞书群机器人",
    async send(message) {
      const response = await fetchWithTimeout(webhook, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          msg_type: "text",
          content: {
            text: `${message.title}\n\n${message.content}`,
          },
        }),
      });
      const data = (await response.json().catch(() => null)) as {
        code?: number;
        StatusCode?: number;
        msg?: string;
      } | null;

      if (
        !response.ok ||
        (Number(data?.code) !== 0 &&
          Number(data?.StatusCode) !== 0)
      ) {
        throw new Error(data?.msg ?? "飞书机器人返回异常");
      }

      return { channel: "feishu", label: "飞书群机器人", ok: true };
    },
  };
}

function ntfySender(): Sender | null {
  const topic = process.env.NTFY_TOPIC;
  if (!topic) return null;
  const baseUrl = (process.env.NTFY_BASE_URL ?? "https://ntfy.sh")
    .replace(/\/$/, "");

  return {
    channel: "ntfy",
    label: "ntfy 推送",
    async send(message) {
      const response = await fetchWithTimeout(
        `${baseUrl}/${encodeURIComponent(topic)}`,
        {
          method: "POST",
          headers: {
            "content-type": "text/plain; charset=utf-8",
          },
          body: `${message.title}\n\n${message.content}`,
        },
      );

      if (!response.ok) {
        throw new Error(`ntfy 返回 ${response.status}`);
      }

      return { channel: "ntfy", label: "ntfy 推送", ok: true };
    },
  };
}

function resendSender(): Sender | null {
  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.ALERT_EMAIL_TO;
  if (!apiKey || !to) return null;
  const from =
    process.env.RESEND_FROM ?? "仓鼠计划 <onboarding@resend.dev>";

  return {
    channel: "resend",
    label: "邮件（Resend）",
    async send(message) {
      const response = await fetchWithTimeout(
        "https://api.resend.com/emails",
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            from,
            to: [to],
            subject: message.title,
            html: `<p>${message.content.replaceAll("\n", "<br/>")}</p>`,
          }),
        },
      );
      const data = (await response.json().catch(() => null)) as {
        id?: string;
        message?: string;
      } | null;

      if (!response.ok || !data?.id) {
        throw new Error(data?.message ?? "邮件服务返回异常");
      }

      return { channel: "resend", label: "邮件（Resend）", ok: true };
    },
  };
}

export function getConfiguredSenders(): Sender[] {
  return [
    pushPlusSender(),
    serverChanSender(),
    feishuSender(),
    ntfySender(),
    resendSender(),
  ].filter((sender): sender is Sender => sender !== null);
}

export async function sendNotification(
  message: NotificationMessage,
): Promise<NotificationResult> {
  const senders = getConfiguredSenders();
  if (senders.length === 0) {
    return {
      ok: false,
      results: [],
      error: "没有配置任何推送通道",
    };
  }

  const results = await Promise.all(
    senders.map(async (sender) => {
      try {
        return await sender.send(message);
      } catch (error) {
        return {
          channel: sender.channel,
          label: sender.label,
          ok: false,
          error:
            error instanceof Error ? error.message : "发送失败",
        } satisfies ChannelResult;
      }
    }),
  );

  return {
    ok: results.some((result) => result.ok),
    results,
  };
}
