/**
 * 不依赖 Prisma 具体错误类实例的安全判断，避免跨运行时/打包后的
 * instanceof 不稳定问题。
 */
export function hasPrismaErrorCode(
  error: unknown,
  code: string,
): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === code
  );
}
