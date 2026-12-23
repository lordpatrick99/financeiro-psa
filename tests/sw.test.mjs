// Teste do service worker: abre o app num navegador de verdade e confere que o
// service worker registra e fica ativo. Sem ele o app não abre offline nem recebe
// notificações — e a falha é silenciosa, por isso este teste existe.
//   node --test tests/sw.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TIPO = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".webmanifest": "application/manifest+json",
};

let srv, nav, ctx, pag, url;

before(async () => {
  srv = http
    .createServer((q, r) => {
      const p = path.join(RAIZ, decodeURIComponent(q.url.split("?")[0]).replace(/^\/$/, "/index.html"));
      if (!p.startsWith(RAIZ) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) {
        r.writeHead(404).end();
        return;
      }
      r.writeHead(200, { "content-type": TIPO[path.extname(p)] || "application/octet-stream" });
      fs.createReadStream(p).pipe(r);
    })
    .listen(0);
  url = `http://localhost:${srv.address().port}/`;
  nav = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  // localhost conta como origem segura, então o service worker pode registrar
  ctx = await nav.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
  pag = await ctx.newPage();
  await pag.goto(url);
  await pag.evaluate(() => localStorage.setItem("fpsa_modo", "local"));
  await pag.reload();
});

after(async () => {
  await nav?.close();
  srv?.close();
});

test("o service worker registra e fica ativo", async () => {
  const r = await pag.waitForFunction(
    () => window.swEstado && window.swEstado.estado !== "registrando" && window.swEstado,
    null,
    { timeout: 15000 },
  );
  const estado = await r.jsonValue();
  assert.equal(estado.estado, "ok", `service worker não registrou: ${estado.erro || ""}`);

  let ativo = false;
  for (let i = 0; i < 60 && !ativo; i++) {
    ativo = await pag.evaluate(async () => {
      const g = await navigator.serviceWorker.getRegistration();
      return !!(g && g.active);
    });
    if (!ativo) await new Promise((r) => setTimeout(r, 250));
  }
  assert.equal(ativo, true, "o service worker registrou mas nunca ficou ativo");
});

test("a falha do service worker fica visível, não é engolida", async () => {
  // index.html precisa guardar o resultado em window.swEstado e avisar no console.
  const html = fs.readFileSync(path.join(RAIZ, "index.html"), "utf8");
  assert.match(html, /window\.swEstado/, "index.html deve expor window.swEstado");
  assert.doesNotMatch(
    html,
    /register\("sw\.js"\)\.catch\(\(\) => \{\}\)/,
    "o catch vazio esconde falhas do service worker",
  );
});

test("o que o service worker guarda existe mesmo no repositório", async () => {
  const sw = fs.readFileSync(path.join(RAIZ, "sw.js"), "utf8");
  const lista = sw.match(/const ARQ = \[([\s\S]*?)\];/)[1];
  const arquivos = [...lista.matchAll(/"([^"]+)"/g)].map((m) => m[1]).filter((f) => f !== "./");
  const faltando = arquivos.filter((f) => !fs.existsSync(path.join(RAIZ, f)));
  assert.deepEqual(faltando, [], "arquivos listados no sw.js que não existem");
});
