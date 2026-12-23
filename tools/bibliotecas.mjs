// Confere se as bibliotecas congeladas em js/vendor/ estão atrasadas.
// Lê a versão de dentro de cada arquivo e compara com a última publicada no npm.
// Sai com erro se alguma estiver para trás — é isso que faz o job abrir a issue.
//   node tools/bibliotecas.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// arquivo em js/vendor  →  pacote no npm  +  como achar a versão dentro do arquivo
const LIBS = [
  ["firebase-app-compat.js", "firebase", /registerVersion\("firebase","([\d.]+)"/],
  ["firebase-auth-compat.js", "@firebase/auth-compat", /"@firebase\/auth-compat","([\d.]+)"/],
  ["firebase-firestore-compat.js", "@firebase/firestore-compat", /"@firebase\/firestore-compat","([\d.]+)"/],
  ["firebase-messaging-compat.js", "@firebase/messaging-compat", /"@firebase\/messaging-compat","([\d.]+)"/],
  ["pdf.min.mjs", "pdfjs-dist", /"(\d+\.\d+\.\d+)"/g],
  ["xlsx.full.min.js", "xlsx", /version="(\d+\.\d+\.\d+)"/],
];

const npmUltima = async (pkg) => {
  try {
    const r = await fetch(`https://registry.npmjs.org/${encodeURIComponent(pkg)}/latest`, {
      headers: { accept: "application/vnd.npm.install-v1+json" },
    });
    if (!r.ok) return null;
    return (await r.json()).version || null;
  } catch {
    return null;
  }
};

const cmp = (a, b) => {
  const pa = a.split(".").map(Number), pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  return 0;
};

let atrasadas = 0;
const cacheNpm = new Map();
console.log("| biblioteca | aqui | npm | situação |");
console.log("| --- | --- | --- | --- |");
for (const [arq, pkg, re] of LIBS) {
  const p = path.join(RAIZ, "js/vendor", arq);
  if (!fs.existsSync(p)) {
    console.log(`| ${arq} | — | — | arquivo não existe |`);
    continue;
  }
  const txt = fs.readFileSync(p, "utf8");
  let aqui;
  if (re.global) {
    // alguns bundles repetem a própria versão várias vezes: a mais frequente é a certa
    const conta = new Map();
    for (const m of txt.matchAll(re)) conta.set(m[1], (conta.get(m[1]) || 0) + 1);
    aqui = [...conta.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  } else {
    aqui = (txt.match(re) || [])[1] || null;
  }
  if (!cacheNpm.has(pkg)) cacheNpm.set(pkg, await npmUltima(pkg));
  const la = cacheNpm.get(pkg);
  if (!aqui || !la) {
    console.log(`| ${arq} | ${aqui || "?"} | ${la || "?"} | não consegui comparar |`);
    continue;
  }
  const atras = cmp(aqui, la) < 0;
  if (atras) atrasadas++;
  console.log(`| ${arq} | ${aqui} | ${la} | ${atras ? "**atrasada**" : "em dia"} |`);
}
console.log(`\n${atrasadas} biblioteca(s) atrasada(s).`);
if (atrasadas) process.exit(1);
