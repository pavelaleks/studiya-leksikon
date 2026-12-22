/**
 * Сборка сайта для публикации: ~45 файлов скриптов → несколько, 5 файлов стилей → один.
 * Запускает её GitHub Actions; для локального просмотра сборка не нужна.
 *
 *   node tools/build.mjs <папка _site>     (нужен пакет esbuild)
 *
 * Читает исходники из репозитория, пишет <_site>/build/* и <_site>/css/site-<хеш>.css
 * и переписывает <_site>/index.html. Исходные js/ и css/ в _site остаются:
 * ими пользуются вкладки, открытые до обновления.
 */
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.resolve(process.argv[2] || "_site");
const target = ["es2020", "safari14"];

const json = async (f) => JSON.parse(await readFile(path.join(ROOT, "data", f), "utf8"));
const books = await Promise.all(["orthography.json", "punctuation.json", "stylistics.json"].map(json));
const ruleCount = books.flatMap((b) => b.chapters).reduce((n, c) => n + c.rules.length, 0);

const result = await esbuild.build({
  absWorkingDir: ROOT,
  entryPoints: { app: "js/app.js" },
  outdir: path.join(OUT, "build"),
  entryNames: "[name]-[hash]",
  chunkNames: "[name]-[hash]",
  bundle: true,
  splitting: true,
  format: "esm",
  minify: true,
  charset: "utf8",
  target,
  metafile: true,
  legalComments: "none",
  logLevel: "warning",
  plugins: [
    {
      name: "leksikon",
      setup(b) {
        // «./ui.js» и «./ui.js?v=land206» — один и тот же модуль
        b.onResolve({ filter: /\?v=/ }, (a) => ({ path: path.resolve(a.resolveDir, a.path.split("?")[0]) }));
        b.onLoad({ filter: /[\\/]js[\\/]config\.js$/ }, async (a) => {
          const src = await readFile(a.path, "utf8");
          const contents = src.replace(/RULE_COUNT = \d+/, `RULE_COUNT = ${ruleCount}`);
          return { contents, loader: "js" };
        });
      },
    },
  ],
});

const outputs = Object.entries(result.metafile.outputs).map(([file, o]) => ({ ...o, url: "./build/" + path.basename(file) }));
const entry = outputs.find((o) => o.entryPoint === "js/app.js");
const byName = new Map(outputs.map((o) => [path.basename(o.url), o]));
const needed = new Set();
(function walk(o) {
  for (const i of o.imports) {
    const dep = byName.get(path.basename(i.path));
    if (i.kind !== "import-statement" || !dep || needed.has(dep.url)) continue;
    needed.add(dep.url);
    walk(dep);
  }
})(entry);

let html = await readFile(path.join(ROOT, "index.html"), "utf8");
const sheets = [...html.matchAll(/ *<link rel="stylesheet" href="\.\/(css\/[^"?]+)[^"]*" \/>\n/g)];
if (!sheets.length) throw new Error("В index.html не нашлись стили");
const parts = await Promise.all(sheets.map((m) => readFile(path.join(ROOT, m[1]), "utf8")));
const css = (await esbuild.transform(parts.join("\n"), { loader: "css", minify: true, charset: "utf8", target })).code;
const cssName = `css/site-${createHash("sha256").update(css).digest("hex").slice(0, 8)}.css`;
await writeFile(path.join(OUT, cssName), css); // рядом с css/fonts и css/art — относительные пути сохраняются

sheets.forEach((m, i) => {
  html = html.replace(m[0], i ? "" : `    <link rel="stylesheet" href="./${cssName}" />\n${[...needed].map((u) => `    <link rel="modulepreload" href="${u}" />\n`).join("")}`);
});
const before = html;
html = html.replace(/<script type="module" src="\.\/js\/app\.js[^"]*">/, `<script type="module" src="${entry.url}">`);
if (html === before) throw new Error("В index.html не нашёлся js/app.js");
await writeFile(path.join(OUT, "index.html"), html);

const kb = (n) => Math.round(n / 1024) + " КБ";
const first = [entry, ...outputs.filter((o) => needed.has(o.url))];
console.log(`Скрипты: ${outputs.length} файлов, ${kb(outputs.reduce((n, o) => n + o.bytes, 0))}; для первого экрана ${first.length}, ${kb(first.reduce((n, o) => n + o.bytes, 0))}. Стили: ${kb(css.length)}. Правил: ${ruleCount}.`);
