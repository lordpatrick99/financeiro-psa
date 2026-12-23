// Orçamento de peso da primeira tela.
// Lê o index.html, soma o que o navegador baixa antes de desenhar (JS e CSS, já comprimidos)
// e falha se passar do teto. Evita que uma biblioteca nova entre sem ninguém perceber.
//   node tools/orcamento.mjs           → mede a pasta do repositório
//   node tools/orcamento.mjs site      → mede a pasta publicada (minificada)
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const base = path.join(RAIZ, process.argv[2] || ".");

// tetos em KB (gzip). Mexer aqui é uma decisão consciente, não um acidente.
const TETO_TELA = 200; // tudo que carrega antes da primeira tela
const TETO_PROPRIO = 140; // só o código do AlenBank, sem bibliotecas

const html = fs.readFileSync(path.join(base, "index.html"), "utf8");
const arquivos = [
  ...[...html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]),
  ...[...html.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g)].map((m) => m[1]),
].filter((f) => !/^https?:/.test(f));

const gz = (f) => zlib.gzipSync(fs.readFileSync(path.join(base, f)), { level: 9 }).length;

let tela = 0,
  proprio = 0;
const linhas = [];
for (const f of arquivos) {
  if (!fs.existsSync(path.join(base, f))) continue;
  const kb = gz(f) / 1024;
  const lib = f.includes("/vendor/");
  tela += kb;
  if (!lib) proprio += kb;
  linhas.push([f, kb, lib]);
}

linhas.sort((a, b) => b[1] - a[1]);
for (const [f, kb, lib] of linhas)
  console.log(`${kb.toFixed(1).padStart(7)} KB  ${lib ? "lib " : "    "}${f}`);
console.log("-".repeat(52));
console.log(`${tela.toFixed(1).padStart(7)} KB  primeira tela   (teto ${TETO_TELA} KB)`);
console.log(`${proprio.toFixed(1).padStart(7)} KB  código próprio  (teto ${TETO_PROPRIO} KB)`);

const erros = [];
if (tela > TETO_TELA) erros.push(`primeira tela em ${tela.toFixed(1)} KB, teto ${TETO_TELA} KB`);
if (proprio > TETO_PROPRIO)
  erros.push(`código próprio em ${proprio.toFixed(1)} KB, teto ${TETO_PROPRIO} KB`);
if (erros.length) {
  console.error("\nOrçamento estourado:\n  " + erros.join("\n  "));
  process.exit(1);
}
console.log("\nDentro do orçamento.");
