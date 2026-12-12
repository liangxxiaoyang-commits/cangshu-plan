"use strict";

/**
 * Prisma 6.19.3 在部分 Windows / npm 安装组合下不会把 @prisma/client/default.d.ts
 * 写成正确的转发声明，导致 `tsc --noEmit` 报 TS7016/TS2305。
 *
 * 该 postinstall 钩子只修复这个生成产物，不改动 Prisma 运行时。
 */
const fs = require("node:fs");
const path = require("node:path");

const target = path.join(
  __dirname,
  "..",
  "node_modules",
  "@prisma",
  "client",
  "default.d.ts",
);
const expected = 'export * from ".prisma/client/default";\n';

function main() {
  let current = "";
  try {
    current = fs.readFileSync(target, "utf8");
  } catch {
    // 文件不存在时直接写入。
  }

  if (current.trim() === expected.trim()) return;

  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, expected, "utf8");
  console.log("[postinstall] fixed @prisma/client/default.d.ts");
}

main();
