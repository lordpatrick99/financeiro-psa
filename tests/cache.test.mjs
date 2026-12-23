// Teste do cache local: os dados do app saíram do localStorage (síncrono, lido
// antes da primeira pintura) para o IndexedDB. O que importa provar aqui:
//   1. quem já tinha a chave antiga é migrado sozinho, sem perder nada;
//   2. depois da migração a chave de 305 KB some do localStorage;
//   3. numa segunda abertura os dados vêm do IndexedDB;
//   4. sem IndexedDB o app continua funcionando, caindo no localStorage.
//   node --test tests/cache.test.mjs
import { test, before, after, beforeEach } from "node:test";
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
  ],
  cartao: { ref: mes(), mbBase: mes(), meses: {}, fech: {}, itens: [] },
};
const CHAVE_LS = "financeiro_psa_cache";

let srv, nav, url, ctx, pag;

// lê a chave "dados" do IndexedDB a partir da página
const lerIdb = (p) =>
  p.evaluate(
    () =>
      new Promise((ok) => {
        const r = indexedDB.open("alenbank", 1);
        r.onupgradeneeded = () => {
          if (!r.result.objectStoreNames.contains("cache"))
            r.result.createObjectStore("cache");
        };
        r.onsuccess = () => {
          let g;
          try {
            g = r.result.transaction("cache", "readonly").objectStore("cache").get("dados");
          } catch {
            return ok(null);
          }
          g.onsuccess = () => ok(g.result ?? null);
          g.onerror = () => ok(null);
        };
        r.onerror = () => ok(null);
      }),
  );

// espera até fn() devolver algo verdadeiro, ou falha
async function até(fn, oque, ms = 5000) {
  const fim = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > fim) throw new Error("tempo esgotado esperando: " + oque);
    await new Promise((r) => setTimeout(r, 100));
  }
}

// o lançamento só aparece na aba Negócios; no Painel fica só o badge de contagem
async function abrirNegocios(p) {
  await p.keyboard.press("Escape");
  await p.evaluate(() => document.querySelector("#ov")?.classList.remove("on"));
  await p.click('button[data-v="n"]');
  await p.waitForTimeout(400);
  return p.evaluate(() => document.body.innerText);
}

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
});

after(async () => {
  await nav?.close();
  srv?.close();
});

// cada teste começa num contexto limpo: localStorage e IndexedDB zerados
beforeEach(async () => {
  await ctx?.close();
  ctx = await nav.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: "block" });
  await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
  pag = await ctx.newPage();
});

test("migra a chave antiga do localStorage para o IndexedDB", async () => {
  await pag.goto(url);
  await pag.evaluate((d) => {
    localStorage.setItem("fpsa_modo", "local");
    localStorage.setItem("financeiro_psa_cache", JSON.stringify(d));
  }, DADOS);
  await pag.reload();

  const guardado = await até(() => lerIdb(pag), "os dados aparecerem no IndexedDB");
  assert.equal(guardado.lanc[0].desc, "Salário", "o lançamento tem que sobreviver à migração");
  assert.equal(guardado.lanc[0].valor, 5000);
});

test("some com os 305 KB do localStorage depois de migrar", async () => {
  await pag.goto(url);
  await pag.evaluate((d) => {
    localStorage.setItem("fpsa_modo", "local");
    localStorage.setItem("financeiro_psa_cache", JSON.stringify(d));
  }, DADOS);
  await pag.reload();
  await até(() => lerIdb(pag), "a migração acontecer");

  const aindaLa = await até(
    async () => (await pag.evaluate((k) => localStorage.getItem(k) === null, CHAVE_LS)) || null,
    "a chave antiga sair do localStorage",
  );
  assert.ok(aindaLa);
});

test("na segunda abertura os dados vêm do IndexedDB, sem localStorage", async () => {
  await pag.goto(url);
  await pag.evaluate((d) => {
    localStorage.setItem("fpsa_modo", "local");
    localStorage.setItem("financeiro_psa_cache", JSON.stringify(d));
  }, DADOS);
  await pag.reload();
  await até(() => lerIdb(pag), "a migração acontecer");

  // garante que não sobrou nada do caminho antigo e abre de novo
  await pag.evaluate((k) => localStorage.removeItem(k), CHAVE_LS);
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.reload();
  await pag.waitForTimeout(900);

  assert.deepEqual(erros, [], "não pode haver erro de JavaScript ao ler do IndexedDB");
  const texto = await abrirNegocios(pag);
  assert.ok(texto.includes("Salário"), "o lançamento guardado tem que aparecer na tela");
  assert.ok(texto.includes("5.000,00"), "e o valor tem que bater");
});

test("sem IndexedDB o app abre e cai no localStorage", async () => {
  // simula aba anônima / navegador que nega IndexedDB
  await ctx.addInitScript(() => {
    Object.defineProperty(window, "indexedDB", { get: () => undefined, configurable: true });
  });
  const pag2 = await ctx.newPage();
  const erros = [];
  pag2.on("pageerror", (e) => erros.push(String(e)));
  await pag2.goto(url);
  await pag2.evaluate((d) => {
    localStorage.setItem("fpsa_modo", "local");
    localStorage.setItem("financeiro_psa_cache", JSON.stringify(d));
  }, DADOS);
  await pag2.reload();
  await pag2.waitForTimeout(900);

  assert.deepEqual(erros, [], "sem IndexedDB o app não pode quebrar");
  const texto = await abrirNegocios(pag2);
  assert.ok(texto.includes("Salário"), "tem que ler do localStorage quando não há IndexedDB");
  const continua = await pag2.evaluate((k) => localStorage.getItem(k) !== null, CHAVE_LS);
  assert.ok(continua, "sem IndexedDB a chave do localStorage tem que continuar lá");
});

test("uma alteração real do app chega ao IndexedDB", async () => {
  await pag.goto(url);
  await pag.evaluate((d) => {
    localStorage.setItem("fpsa_modo", "local");
    localStorage.setItem("financeiro_psa_cache", JSON.stringify(d));
  }, DADOS);
  await pag.reload();
  await até(() => lerIdb(pag), "a migração acontecer");

  // zera o IndexedDB: se o valor voltar, foi o gravar() que escreveu,
  // não a migração do localStorage (que já aconteceu e limpou a chave)
  await pag.evaluate(
    () =>
      new Promise((ok) => {
        const r = indexedDB.open("alenbank", 1);
        r.onsuccess = () => {
          const t = r.result.transaction("cache", "readwrite");
          t.objectStore("cache").delete("dados");
          t.oncomplete = () => ok(1);
          t.onerror = () => ok(1);
        };
        r.onerror = () => ok(1);
      }),
  );
  assert.equal(await lerIdb(pag), null, "o IndexedDB tem que estar vazio aqui");

  await pag.evaluate(() =>
    window.FPSA.mutate("teste de gravação", (S) => {
      S.lanc[0].valor = 7777;
    }),
  );

  const g = await até(
    async () => {
      const v = await lerIdb(pag);
      return v && v.lanc && v.lanc[0].valor === 7777 ? v : null;
    },
    "a alteração chegar ao IndexedDB",
  );
  assert.equal(g.lanc[0].valor, 7777);
});

test("gravações seguidas: vale a última", async () => {
  await pag.goto(url);
  await pag.evaluate((d) => {
    localStorage.setItem("fpsa_modo", "local");
    localStorage.setItem("financeiro_psa_cache", JSON.stringify(d));
  }, DADOS);
  await pag.reload();
  await até(() => lerIdb(pag), "a migração acontecer");

  // dispara cinco alterações sem esperar: o cache descarta as do meio,
  // mas o valor final tem que ser o da última
  await pag.evaluate(() => {
    for (let i = 1; i <= 5; i++)
      window.FPSA.mutate("alteração " + i, (S) => {
        S.lanc[0].valor = i * 100;
      });
  });

  const g = await até(
    async () => {
      const v = await lerIdb(pag);
      return v && v.lanc && v.lanc[0].valor === 500 ? v : null;
    },
    "a última gravação chegar ao IndexedDB",
  );
  assert.equal(g.lanc[0].valor, 500, "tem que ficar o valor da última alteração");
});
