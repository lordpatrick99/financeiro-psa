// Teste da camada de nuvem (js/nuvem.js) com um Firebase de mentira.
// Exercita carregar / salvar / versão / escutar / backups / log sem tocar no
// Firestore de verdade. Existe para que mexer nessa camada deixe de ser no escuro.
//   node --test tests/nuvem.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TIPO = { ".js": "text/javascript", ".html": "text/html" };

// Firebase falso: guarda tudo em memória e imita só o que o nuvem.js usa.
const FALSO = `
window.__fb = { docs: new Map(), escritas: 0, carregouFirestore: false };
const D = window.__fb.docs;
// como no Firestore, .id é só o último trecho do caminho
const snap = (cam) => ({
  id: cam.split("/").pop(), exists: D.has(cam), metadata: { hasPendingWrites: false },
  data: () => JSON.parse(JSON.stringify(D.get(cam) || {})),
});
function ref(cam) {
  return {
    id: cam.split("/").pop(),
    get: async () => snap(cam),
    set: async (v, o) => { window.__fb.escritas++; D.set(cam, o && o.merge ? { ...(D.get(cam) || {}), ...v } : v); },
    delete: async () => { D.delete(cam); },
    collection: (c) => col(cam + "/" + c),
    onSnapshot: (ok) => { window.__fb.ouvindo = true; return () => { window.__fb.ouvindo = false; }; },
  };
}
function col(cam) {
  const docs = () => [...D.keys()].filter((k) => k.startsWith(cam + "/") && k.slice(cam.length + 1).indexOf("/") < 0);
  const q = {
    doc: (id) => ref(cam + "/" + (id || "auto" + Math.random().toString(36).slice(2))),
    orderBy: () => q, limit: (n) => ({ ...q, _n: n }),
    get: async () => ({ docs: docs().map(snap), size: docs().length, forEach(f) { this.docs.forEach(f); } }),
  };
  return q;
}
window.firebase = {
  initializeApp() {},
  auth: Object.assign(() => ({
    // o Firebase real avisa de forma assíncrona; o falso faz igual
    onAuthStateChanged: (f) => { setTimeout(() => f({ displayName: "Teste", email: "t@t" }), 0); return () => {}; },
    getRedirectResult: async () => ({}), signOut: async () => {},
    signInWithPopup: async () => ({ user: { email: "t@t" } }),
  }), { GoogleAuthProvider: function () { this.setCustomParameters = () => {}; } }),
  firestore: Object.assign(() => ({
    doc: (c) => ref(c),
    batch: () => ({ set() {}, delete() {}, commit: async () => {} }),
    runTransaction: async (f) => f({
      get: async (r) => r.get(), set: (r, v) => r.set(v), delete: (r) => r.delete(),
    }),
  }), { FieldValue: { serverTimestamp: () => Date.now() } }),
};
`;

let srv, nav, pag, url;
const erros = [];

before(async () => {
  srv = http
    .createServer((q, r) => {
      if (q.url === "/") {
        r.writeHead(200, { "content-type": "text/html" });
        r.end(`<!doctype html><meta charset=utf-8><body>
          <script>window.FIREBASE_CONFIG={apiKey:"falsa",projectId:"p",appId:"a",messagingSenderId:"1",vapidKey:"v"}</script>
          <script src="/js/nuvem.js"></script></body>`);
        return;
      }
      const p = path.join(RAIZ, decodeURIComponent(q.url.split("?")[0]));
      if (!p.startsWith(RAIZ) || !fs.existsSync(p)) { r.writeHead(404).end(); return; }
      r.writeHead(200, { "content-type": TIPO[path.extname(p)] || "application/octet-stream" });
      fs.createReadStream(p).pipe(r);
    })
    .listen(0);
  url = `http://localhost:${srv.address().port}/`;
  nav = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const ctx = await nav.newContext({ serviceWorkers: "block" });
  await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
  await ctx.addInitScript(FALSO);
  pag = await ctx.newPage();
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(url);
  await pag.waitForFunction(() => window.Nuvem && window.Nuvem.pronto);
});

after(async () => { await nav?.close(); srv?.close(); });

test("sobe e reconhece o usuário", async () => {
  assert.equal(await pag.evaluate(() => window.Nuvem.ativo), true);
  assert.equal(await pag.evaluate(async () => { await Nuvem.pronto; return Nuvem.email; }), "t@t");
  assert.deepEqual(erros, []);
});

test("base vazia: carregar diz que está vazia", async () => {
  const r = await pag.evaluate(() => Nuvem.carregar());
  assert.equal(r.vazio, true);
});

test("salvar e carregar devolvem o mesmo conteúdo", async () => {
  const dados = { lanc: [{ id: "x", valor: 10 }], cartao: { itens: [] } };
  const sal = await pag.evaluate((d) => Nuvem.salvar(JSON.stringify(d), 0, ["teste"]), dados);
  assert.ok(sal.versao > 0, "salvar deve devolver uma versão nova");
  const lido = await pag.evaluate(() => Nuvem.carregar());
  assert.equal(lido.vazio, undefined);
  assert.deepEqual(JSON.parse(lido.data), dados);
  assert.equal(await pag.evaluate(() => Nuvem.versao()), sal.versao);
});

test("salvar de novo sem mudança não reescreve as partes", async () => {
  const antes = await pag.evaluate(() => window.__fb.escritas);
  const v = await pag.evaluate(() => Nuvem.versao());
  await pag.evaluate((ver) => Nuvem.salvar(JSON.stringify({ lanc: [{ id: "x", valor: 10 }], cartao: { itens: [] } }), ver, ["igual"]), v);
  const depois = await pag.evaluate(() => window.__fb.escritas);
  assert.ok(depois - antes <= 3, `reescreveu demais: ${depois - antes} escritas`);
});

test("escutar devolve uma função que cancela", async () => {
  const r = await pag.evaluate(async () => {
    const off = Nuvem.escutar(() => {});
    await new Promise((r) => setTimeout(r, 150));
    const ligou = window.__fb.ouvindo === true;
    off();
    await new Promise((r) => setTimeout(r, 50));
    return { ligou, desligou: window.__fb.ouvindo === false, tipo: typeof off };
  });
  assert.equal(r.tipo, "function");
  assert.equal(r.ligou, true, "deveria ter aberto o onSnapshot");
  assert.equal(r.desligou, true, "a função devolvida deveria cancelar");
});

test("log e backups respondem", async () => {
  assert.ok(Array.isArray(await pag.evaluate(() => Nuvem.listarLog(5))));
  assert.ok(Array.isArray(await pag.evaluate(() => Nuvem.listarBackups())));
  assert.deepEqual(erros, []);
});

test("nenhum erro de JavaScript em todo o percurso", () => {
  assert.deepEqual(erros, []);
});

test("o Firestore só é baixado quando alguém mexe nos dados", async () => {
  // página nova em que o firebase começa SEM .firestore: o nuvem.js tem que ir
  // buscar o arquivo sozinho. É isto que mantém a tela de login leve.
  const ctx = await nav.newContext({ serviceWorkers: "block" });
  await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
  await ctx.addInitScript(FALSO);
  await ctx.addInitScript(() => {
    window.__guardado = window.firebase.firestore;
    delete window.firebase.firestore;
  });
  let pedidos = 0;
  await ctx.route("**/js/vendor/firebase-firestore-compat.js", async (rota) => {
    pedidos++;
    await rota.fulfill({
      contentType: "text/javascript",
      body: "window.firebase.firestore = window.__guardado; window.__fb.carregouFirestore = true;",
    });
  });
  const p2 = await ctx.newPage();
  const errs = [];
  p2.on("pageerror", (e) => errs.push(String(e)));
  await p2.goto(url);
  await p2.waitForFunction(() => window.Nuvem && window.Nuvem.pronto);
  await p2.evaluate(() => Nuvem.pronto);

  // antes de mexer nos dados, nada foi baixado
  assert.equal(pedidos, 0, "o Firestore não deveria ser baixado só para abrir o app");
  assert.equal(await p2.evaluate(() => window.__fb.carregouFirestore), false);

  // a primeira operação de dados puxa o SDK e funciona
  const r = await p2.evaluate(() => Nuvem.carregar());
  assert.equal(pedidos, 1, "deveria ter baixado o Firestore uma vez");
  assert.equal(r.vazio, true);

  // a segunda não baixa de novo
  await p2.evaluate(() => Nuvem.versao());
  assert.equal(pedidos, 1, "não deveria baixar o Firestore duas vezes");
  assert.deepEqual(errs, []);
  await ctx.close();
});

test("index.html não carrega o Firestore de entrada", () => {
  const html = fs.readFileSync(path.join(RAIZ, "index.html"), "utf8");
  for (const lib of ["firebase-firestore-compat.js", "firebase-messaging-compat.js"])
    assert.doesNotMatch(
      html,
      new RegExp(`<script[^>]*src="js/vendor/${lib.replace(".", "\\.")}"`),
      `${lib} não deve estar no carregamento inicial`,
    );
});
