// Teste da tela: abre o app de verdade num navegador (sem internet e sem Drive),
// passa pelas 4 abas e confere que nenhum erro de JavaScript aparece.
// Roda na publicação: se falhar, nada vai para o ar.
//   npx playwright install chromium   (uma vez)
//   node --test tests/tela.test.mjs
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
  ".css": "text/css",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".webmanifest": "application/manifest+json",
};

// mês atual e anteriores no formato AAAA-MM
const mes = (d = 0) => {
  const t = new Date();
  t.setDate(1);
  t.setMonth(t.getMonth() + d);
  return t.toISOString().slice(0, 7);
};
const DADOS = {
  historico: [],
  lanc: [
    { id: "l1", desc: "Salário", tipo: "r", valor: 5000, data: mes() + "-05", cat: "Trabalho" },
    { id: "l2", desc: "Aluguel", tipo: "d", valor: 1200, data: mes() + "-10", cat: "Casa" },
  ],
  cartao: {
    ref: mes(),
    mbBase: mes(),
    meses: {},
    fech: {},
    itens: [
      { id: "a", desc: "Loja A", pessoa: "Patrick", cartao: "Santander", valor: 100, data: mes(-1) + "-02", pa: 1, pn: 3, pg: false },
      { id: "b", desc: "Loja B", pessoa: "Ana", cartao: "Santander", valor: 50, data: mes(-1) + "-03", pa: 2, pn: 2, pg: false },
    ],
  },
};

let srv, nav, pag, url;
const erros = [];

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
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: "block" });
  // sem internet: só o próprio site responde
  await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
  pag = await ctx.newPage();
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(url);
  // sem Firebase no teste: usa só a cópia do aparelho
  await pag.evaluate((d) => {
    localStorage.setItem("fpsa_modo", "local");
    localStorage.setItem("financeiro_psa_cache", JSON.stringify(d));
  }, DADOS);
  await pag.reload();
  await pag.waitForTimeout(800);
  await pag.keyboard.press("Escape");
  await pag.evaluate(() => document.querySelector("#ov")?.classList.remove("on"));
});

after(async () => {
  await nav?.close();
  srv?.close();
});

test("abre sem erros", () => {
  assert.deepEqual(erros, []);
});

for (const [v, nome] of [["p", "Painel"], ["n", "Negócios"], ["c", "Cartão"], ["a", "AlenPay"]]) {
  test(`aba ${nome} abre sem erros`, async () => {
    await pag.click(`button[data-v="${v}"]`);
    await pag.waitForTimeout(400);
    assert.deepEqual(erros, []);
  });
}

test("cartão: pagar tudo fecha o mês sozinho", async () => {
  await pag.click('button[data-v="c"]');
  const antes = await pag.textContent("#ctMes");
  for (const id of ["a", "b"]) {
    await pag.evaluate((i) => document.querySelector(`[data-a=ctPg][data-id="${i}"]`).click(), id);
    await pag.waitForTimeout(1100);
  }
  const depois = await pag.textContent("#ctMes");
  assert.notEqual(depois, antes, "o mês deveria ter virado");
  assert.match(await pag.textContent("#bFechaCt"), /^Fechar /);
  assert.deepEqual(erros, []);
});

test("AlenPay: simula, cadastra cliente, fecha contrato e recebe parcela", async () => {
  await pag.click('button[data-v="a"]');
  if (await pag.isHidden("#apSimBox")) await pag.click("#tgApSim"); // simulador começa recolhido
  await pag.fill("#apValor", "10.000,00");
  await pag.fill("#apTaxa", "3");
  await pag.fill("#apN", "12");
  await pag.waitForTimeout(200);
  assert.match(await pag.textContent("#apRes"), /12x de/);
  assert.match(await pag.textContent("#apKpi"), /CDI/);
  await pag.click("#apFechar"); // sem clientes: abre o cadastro
  await pag.fill('#dlg input[name="nome"]', "Cliente Teste");
  await pag.click("#dlg button.pri");
  await pag.waitForTimeout(200);
  await pag.click("#dlg button.pri"); // fecha o contrato
  await pag.waitForTimeout(400);
  assert.equal(await pag.isHidden("#apCtrC"), false);
  assert.match(await pag.textContent("#apCtr"), /Cliente Teste/);
  await pag.click(".ap-pay >> nth=0");
  await pag.click("#dlg button.pri");
  await pag.waitForTimeout(300);
  assert.match(await pag.textContent("#apCtr"), /1 de 12 pagas/);
  assert.equal(await pag.isHidden("#apTopC"), false); // KPIs do contrato no topo
  assert.match(await pag.textContent("#apCKpi"), /Juros já recebidos/);
  await pag.click('#apModo button[data-m="cart"]');
  await pag.click('#apNx button[data-n="5"]');
  assert.match(await pag.textContent("#apRes"), /5x no cartão/);
  assert.deepEqual(erros, []);
});
