// Monta js/app.js juntando os módulos de src/app/ (na ordem do nome).
// Os módulos compartilham o mesmo escopo (o bloco { ... } do app), então é só concatenar.
//   node tools/montar.mjs            → gera js/app.js
//   node tools/montar.mjs --conferir → falha se js/app.js estiver diferente dos módulos
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(RAIZ, "src/app");
const CAB =
  "/* GERADO por tools/montar.mjs a partir de src/app/*.js — edite os módulos, não este arquivo. */\n";
const txt =
  CAB +
  fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".js"))
    .sort()
    .map((f) => fs.readFileSync(path.join(dir, f), "utf8"))
    .join("");
const alvo = path.join(RAIZ, "js/app.js");
if (process.argv.includes("--conferir")) {
  if (fs.readFileSync(alvo, "utf8") !== txt) {
    console.error("js/app.js está desatualizado: rode  node tools/montar.mjs");
    process.exit(1);
  }
  console.log("js/app.js confere com src/app/");
} else {
  fs.writeFileSync(alvo, txt);
  console.log("js/app.js montado de " + fs.readdirSync(dir).length + " módulos");
}
