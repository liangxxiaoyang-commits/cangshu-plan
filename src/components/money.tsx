"use client";

import { usePrivacy } from "./privacy-provider";

export function Money({
  fen,
  className,
}: {
  fen: number;
  className?: string;
}) {
  const { masked } = usePrivacy();

  if (masked) {
    return <span className={className}>****</span>;
  }

  const formatted = formatFenAsYuan(fen);
  const text = formatted.startsWith("-")
    ? `-¥${formatted.slice(1)}`
    : `¥${formatted}`;

  return <span className={className}>{text}</span>;
}

function formatFenAsYuan(fen: number): string {
  if (!Number.isSafeInteger(fen)) return "0.00";
  const sign = fen < 0 ? "-" : "";
  const absoluteFen = Math.abs(fen);
  const yuan = Math.floor(absoluteFen / 100);
  const cents = String(absoluteFen % 100).padStart(2, "0");
  return `${sign}${yuan.toLocaleString("zh-CN")}.${cents}`;
}
