"use client";

import { useState, type ChangeEvent } from "react";

import {
  cardClass,
  helperClass,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/settings/form-ui";
import type { ParsedHoldingItem } from "@/lib/ai/holding-schema";
import {
  CATEGORY_KEYS,
  CATEGORY_LABELS,
  type CategoryKey,
} from "@/lib/finance/rebalance";
import { CURRENCIES, type Currency } from "@/lib/finance/fx";

const MAX_IMAGES = 3;
const MAX_DATA_URL_LENGTH = 1_300_000;

const CONFIDENCE_LABELS = {
  high: "高",
  medium: "中",
  low: "低",
} as const;

const CURRENCY_LABELS: Record<Currency, string> = {
  CNY: "人民币",
  USD: "美元",
  HKD: "港币",
};

async function compressImage(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);

  try {
    const image = await new Promise<HTMLImageElement>(
      (resolve, reject) => {
        const element = new Image();
        element.onload = () => resolve(element);
        element.onerror = () => reject(new Error("图片读取失败"));
        element.src = objectUrl;
      },
    );

    const maxWidth = 1400;
    const scale = Math.min(1, maxWidth / image.naturalWidth);
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(
      1,
      Math.round(image.naturalHeight * scale),
    );
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("浏览器不支持图片压缩");

    context.drawImage(image, 0, 0, width, height);

    let quality = 0.82;
    let dataUrl = canvas.toDataURL("image/jpeg", quality);
    while (
      dataUrl.length > MAX_DATA_URL_LENGTH &&
      quality > 0.42
    ) {
      quality -= 0.08;
      dataUrl = canvas.toDataURL("image/jpeg", quality);
    }

    if (dataUrl.length > MAX_DATA_URL_LENGTH * 1.5) {
      throw new Error("图片压缩后仍然过大，请换一张更小的截图");
    }

    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function ScreenshotImport({
  onImport,
}: {
  onImport: (items: ParsedHoldingItem[]) => void;
}) {
  const [images, setImages] = useState<
    Array<{ name: string; dataUrl: string }>
  >([]);
  const [compressing, setCompressing] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);
  const [resultItems, setResultItems] = useState<
    ParsedHoldingItem[] | null
  >(null);

  async function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) return;

    if (images.length + files.length > MAX_IMAGES) {
      setError(`最多上传 ${MAX_IMAGES} 张截图`);
      return;
    }

    setCompressing(true);
    setError("");

    try {
      const compressed: Array<{ name: string; dataUrl: string }> =
        [];
      for (const file of files) {
        if (!file.type.startsWith("image/")) {
          throw new Error("只能上传图片文件");
        }
        if (file.size > 10 * 1024 * 1024) {
          throw new Error("单张图片不能超过 10MB");
        }
        compressed.push({
          name: file.name,
          dataUrl: await compressImage(file),
        });
      }
      setImages((previous) => [...previous, ...compressed]);
    } catch (uploadError) {
      setError(
        uploadError instanceof Error
          ? uploadError.message
          : "图片处理失败，请重试",
      );
    } finally {
      setCompressing(false);
    }
  }

  function removeImage(index: number) {
    setImages((previous) =>
      previous.filter((_, imageIndex) => imageIndex !== index),
    );
    setError("");
  }

  async function handleRecognize() {
    if (images.length === 0) {
      setError("请先选择截图");
      return;
    }

    setPending(true);
    setError("");
    setWarnings([]);

    try {
      const response = await fetch("/api/ai/parse-screenshot", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          images: images.map((image) => image.dataUrl),
        }),
      });
      const data = (await response.json().catch(() => null)) as {
        message?: string;
        data?: {
          items: ParsedHoldingItem[];
          warnings?: string[];
        };
      } | null;

      if (!response.ok || !data?.data) {
        setError(data?.message ?? "识别失败，请稍后重试");
        return;
      }

      if (data.data.items.length === 0) {
        setWarnings(
          data.data.warnings ?? [
            "没有识别到明确的持仓金额，请换一张更清晰的截图，或手动录入。",
          ],
        );
        return;
      }

      setResultItems(data.data.items);
      setWarnings(data.data.warnings ?? []);
    } catch {
      setError("网络异常，请稍后重试");
    } finally {
      setPending(false);
    }
  }

  function updateResultItem(
    index: number,
    patch: Partial<ParsedHoldingItem>,
  ) {
    setResultItems((previous) => {
      if (!previous) return previous;
      return previous.map((item, itemIndex) =>
        itemIndex === index ? { ...item, ...patch } : item,
      );
    });
  }

  function removeResultItem(index: number) {
    setResultItems((previous) =>
      previous
        ? previous.filter((_, itemIndex) => itemIndex !== index)
        : previous,
    );
  }

  function handleConfirmImport() {
    if (!resultItems || resultItems.length === 0) return;
    onImport(resultItems);
    setResultItems(null);
    setImages([]);
    setWarnings([]);
  }

  return (
    <>
      <section className={cardClass}>
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">截图识别（可选）</h2>
          <p className={helperClass}>
            上传支付宝、天天基金或券商的持仓截图。AI
            只生成候选条目，核对后才会填入下面的表单，不会直接保存。
          </p>
        </div>

        <div className="mt-4">
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            multiple
            onChange={handleFiles}
            disabled={compressing || images.length >= MAX_IMAGES}
            className="block w-full text-sm text-muted-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-secondary file:px-3 file:py-2 file:text-sm file:font-medium file:text-foreground"
          />
          <p className={helperClass}>
            最多 {MAX_IMAGES} 张，图片会自动压缩到适合识别的尺寸。
          </p>
        </div>

        {images.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-3">
            {images.map((image, index) => (
              <div key={image.dataUrl} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={image.dataUrl}
                  alt={image.name}
                  className="h-20 w-20 rounded-lg border object-cover"
                />
                <button
                  type="button"
                  onClick={() => removeImage(index)}
                  aria-label={`移除 ${image.name}`}
                  className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-destructive text-xs text-destructive-foreground"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleRecognize}
            disabled={
              pending || compressing || images.length === 0
            }
            className={primaryButtonClass}
          >
            {pending ? "识别中..." : "识别截图"}
          </button>
          {compressing ? (
            <span className={helperClass}>正在压缩图片...</span>
          ) : null}
        </div>

        {error ? (
          <p className="mt-3 text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}

        {warnings.length > 0 ? (
          <ul className="mt-3 space-y-1 rounded-lg bg-secondary p-3 text-xs leading-5 text-muted-foreground">
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        ) : null}
      </section>

      {resultItems ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="核对识别结果"
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border bg-card p-5 shadow-xl"
          >
            <div className="space-y-1">
              <h2 className="text-lg font-semibold">核对识别结果</h2>
              <p className={helperClass}>
                请核对名称、类别、币种和金额。低置信度条目已标黄；确认后只填入表单，仍需点击保存快照才会写入数据库。
              </p>
            </div>

            <div className="mt-4 space-y-3">
              {resultItems.map((item, index) => {
                const low = item.confidence === "low";
                return (
                  <div
                    key={`${item.name}-${index}`}
                    className={`rounded-xl border p-3 ${
                      low
                        ? "border-amber-300 bg-amber-50"
                        : "bg-background"
                    }`}
                  >
                    <div className="grid gap-3 sm:grid-cols-12">
                      <div className="space-y-1 sm:col-span-4">
                        <label className="text-xs text-muted-foreground">
                          名称
                        </label>
                        <input
                          className={inputClass}
                          value={item.name}
                          onChange={(event) =>
                            updateResultItem(index, {
                              name: event.target.value,
                            })
                          }
                        />
                      </div>

                      <div className="space-y-1 sm:col-span-2">
                        <label className="text-xs text-muted-foreground">
                          类别
                        </label>
                        <select
                          className={inputClass}
                          value={item.categoryKey}
                          onChange={(event) =>
                            updateResultItem(index, {
                              categoryKey: event.target
                                .value as CategoryKey,
                            })
                          }
                        >
                          {CATEGORY_KEYS.map((key) => (
                            <option key={key} value={key}>
                              {CATEGORY_LABELS[key]}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1 sm:col-span-2">
                        <label className="text-xs text-muted-foreground">
                          币种
                        </label>
                        <select
                          className={inputClass}
                          value={item.currency}
                          onChange={(event) =>
                            updateResultItem(index, {
                              currency: event.target
                                .value as Currency,
                            })
                          }
                        >
                          {CURRENCIES.map((currency) => (
                            <option key={currency} value={currency}>
                              {CURRENCY_LABELS[currency]}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1 sm:col-span-2">
                        <label className="text-xs text-muted-foreground">
                          金额（元）
                        </label>
                        <input
                          className={inputClass}
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.amountYuan}
                          onChange={(event) =>
                            updateResultItem(index, {
                              amountYuan:
                                Number(event.target.value) || 0,
                            })
                          }
                        />
                      </div>

                      <div className="flex items-end sm:col-span-2">
                        <button
                          type="button"
                          onClick={() => removeResultItem(index)}
                          className="h-10 w-full rounded-lg border text-xs text-muted-foreground transition hover:bg-secondary hover:text-foreground"
                        >
                          移除
                        </button>
                      </div>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span
                        className={`rounded-full px-2 py-0.5 ${
                          low
                            ? "bg-amber-200 text-amber-900"
                            : "bg-secondary"
                        }`}
                      >
                        置信度：{CONFIDENCE_LABELS[item.confidence]}
                      </span>
                      {item.platform ? (
                        <span>平台：{item.platform}</span>
                      ) : null}
                      {item.note ? <span>说明：{item.note}</span> : null}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setResultItems(null)}
                className={secondaryButtonClass}
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleConfirmImport}
                className={primaryButtonClass}
              >
                确认填入表单
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
