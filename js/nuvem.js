// AlenBank · nuvem (Firebase)
// Login Google, dados no Firestore, log de auditoria, backups e notificações push.
// Fala a mesma "língua" da API antiga do Drive (carregar / salvar / versao / backup /
// listarBackups / restaurar), então o app.js quase não precisou mudar.
//
// Estrutura no Firestore (tudo sob alenbank/meta):
//   alenbank/meta                 { versao, atualizado, quem, partes: {secao: [ids]}, hash: {secao}, ultimoBackup }
//   alenbank/meta/partes/{id}     { j: pedaço do JSON da seção }   (seções grandes viram vários pedaços)
//   alenbank/meta/log/{auto}      { t, quem, msgs, versao, mud: [{p, a, d}] }   ← quem mudou o quê
//   alenbank/meta/backups/{dia}   { t, tam, n, quem }  +  backups/{dia}/p/{i} { j }
//   alenbank/meta/tokens/{token}  { t, ua }   ← aparelhos com notificação ligada
(() => {
  const CFG = window.FIREBASE_CONFIG;
  const N = {
    ativo: false,
    erro: "",
    usuario: null,
    nome: "",
    email: "",
  };
  window.Nuvem = N;
  // modo de teste/sem nuvem: ?local ou localStorage.fpsa_modo = "local"
  let local = false;
  try {
    local =
      /[?&]local\b/.test(location.search) ||
      localStorage.getItem("fpsa_modo") === "local";
  } catch {}
  if (!CFG || !CFG.apiKey || local || typeof firebase === "undefined") {
    N.pronto = Promise.resolve(null);
    return;
  }

  firebase.initializeApp(CFG);
  const auth = firebase.auth();
  N.ativo = true;

  // Carrega um script do próprio site uma única vez.
  const scripts = new Map();
  function carregarScript(src) {
    if (!scripts.has(src))
      scripts.set(
        src,
        new Promise((ok, erro) => {
          const e = document.createElement("script");
          e.src = src;
          e.onload = () => ok();
          e.onerror = () => {
            scripts.delete(src);
            erro(new Error("Não consegui baixar " + src));
          };
          document.head.appendChild(e);
        }),
      );
    return scripts.get(src);
  }

  /* ---------- login Google ---------- */
  const prov = new firebase.auth.GoogleAuthProvider();
  prov.setCustomParameters({ prompt: "select_account" });
  N.pronto = new Promise((ok) => {
    auth.getRedirectResult().catch((e) => (N.erro = msgErro(e)));
    const off = auth.onAuthStateChanged((u) => {
      setUser(u);
      off();
      ok(u);
    });
  });
  auth.onAuthStateChanged(setUser);
  function setUser(u) {
    N.usuario = u || null;
    N.nome = (u && (u.displayName || u.email)) || "";
    N.email = (u && u.email) || "";
  }
  N.entrar = async () => {
    try {
      const r = await auth.signInWithPopup(prov);
      return r.user;
    } catch (e) {
      // popup bloqueado (alguns navegadores/PWA): vai por redirecionamento
      if (
        /popup-blocked|popup-closed-by-user|operation-not-supported|cancelled-popup/.test(
          e.code || "",
        ) &&
        e.code !== "auth/popup-closed-by-user"
      ) {
        await auth.signInWithRedirect(prov);
        return null;
      }
      throw new Error(msgErro(e));
    }
  };
  N.sair = () => auth.signOut();
  N.aoMudarUsuario = (fn) => auth.onAuthStateChanged(fn);
  function msgErro(e) {
    const c = (e && e.code) || "";
    if (/permission-denied/.test(c))
      return "Esta conta Google não tem acesso ao AlenBank.";
    if (/unauthorized-domain/.test(c))
      return "Este endereço ainda não foi liberado no Firebase (Authentication › Settings › Authorized domains).";
    if (/network/.test(c)) return "Sem internet.";
    if (/popup-closed/.test(c)) return "Login cancelado.";
    return (e && e.message) || "erro";
  }
  N.msgErro = msgErro;

  /* ---------- dados ---------- */
  // O SDK do Firestore é o maior pedaço do app (uns 100 KB comprimidos) e não serve
  // para nada na tela de login. Ele só é baixado na primeira vez que alguém mexe nos
  // dados, então a primeira tela deixa de esperar por ele.
  let db, META, PARTES, LOG, BKP, TOK, pFs;
  function fs() {
    pFs ||= (firebase.firestore
      ? Promise.resolve()
      : carregarScript("js/vendor/firebase-firestore-compat.js")
    ).then(() => {
      db = firebase.firestore();
      META = db.doc("alenbank/meta");
      PARTES = META.collection("partes");
      LOG = META.collection("log");
      BKP = META.collection("backups");
      TOK = META.collection("tokens");
    });
    return pFs;
  }
  N.prontoDados = fs;
  const PEDACO = 700000; // caracteres por documento (limite do Firestore é ~1 MB)
  // seções: cada uma é salva só quando muda
  const SEC = ["alenpay", "cartao", "serie", "historico", "lanc"];
  const secDe = (k) => (SEC.includes(k) ? k : "base");
  function dividir(obj) {
    const r = {};
    for (const k of Object.keys(obj)) {
      const s = secDe(k);
      (r[s] = r[s] || {})[k] = obj[k];
    }
    return r;
  }
  const hash = (s) => {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(36) + "." + s.length;
  };
  const quem = () => N.email || "?";

  let ultimo = null; // último estado confirmado na nuvem (para o log de diferenças)

  async function lerTudo(meta) {
    const m = meta.data() || {},
      ids = Object.values(m.partes || {}).flat();
    const docs = await Promise.all(ids.map((id) => PARTES.doc(id).get()));
    const txt = {};
    docs.forEach((d) => (txt[d.id] = (d.data() || {}).j || ""));
    const obj = {};
    for (const [sec, lista] of Object.entries(m.partes || {})) {
      const j = lista.map((id) => txt[id] || "").join("");
      if (j) Object.assign(obj, JSON.parse(j));
    }
    return obj;
  }

  N.carregar = async () => {
    await fs();
    const meta = await META.get({ source: "server" });
    if (!meta.exists) return { vazio: true, versao: 0, data: "{}" };
    const obj = await lerTudo(meta);
    ultimo = obj;
    const m = meta.data();
    return {
      versao: m.versao || 0,
      data: JSON.stringify(obj),
      ultimoBackup: m.ultimoBackup || null,
      quem: m.quem || "",
    };
  };
  N.versao = async () => {
    await fs();
    const m = await META.get({ source: "server" });
    return m.exists ? m.data().versao || 0 : 0;
  };

  // salva só as seções que mudaram, numa transação (versão conferida na hora)
  N.salvar = async (json, ver, msgs) => {
    await fs();
    const obj = JSON.parse(json),
      secs = dividir(obj);
    let conflito = null,
      novaVer = 0;
    const antes = ultimo;
    await db.runTransaction(async (tx) => {
      const meta = await tx.get(META),
        m = meta.exists ? meta.data() : { versao: 0, partes: {}, hash: {} };
      if ((m.versao || 0) !== (ver || 0)) {
        conflito = true;
        return;
      }
      const partes = { ...(m.partes || {}) },
        hs = { ...(m.hash || {}) };
      const apagar = [];
      for (const sec of new Set([...Object.keys(secs), ...Object.keys(partes)])) {
        if (!secs[sec]) {
          apagar.push(...(partes[sec] || []));
          delete partes[sec];
          delete hs[sec];
          continue;
        }
        const j = JSON.stringify(secs[sec]),
          h = hash(j);
        if (hs[sec] === h && partes[sec]) continue;
        const ids = [];
        for (let i = 0, n = 0; i < j.length || i === 0; i += PEDACO, n++) {
          const id = sec + "~" + n;
          ids.push(id);
          tx.set(PARTES.doc(id), { j: j.slice(i, i + PEDACO) });
          if (j.length === 0) break;
        }
        (partes[sec] || [])
          .filter((id) => !ids.includes(id))
          .forEach((id) => apagar.push(id));
        partes[sec] = ids;
        hs[sec] = h;
      }
      apagar.forEach((id) => tx.delete(PARTES.doc(id)));
      novaVer = (m.versao || 0) + 1;
      tx.set(META, {
        ...m,
        versao: novaVer,
        atualizado: Date.now(),
        quem: quem(),
        partes,
        hash: hs,
      });
      tx.set(LOG.doc(), {
        t: Date.now(),
        quem: quem(),
        msgs: (msgs || []).slice(-20),
        versao: novaVer,
        mud: diferencas(antes, obj),
      });
    });
    if (conflito) {
      const r = await N.carregar();
      return { conflito: true, data: r.data, versao: r.versao };
    }
    ultimo = obj;
    backupDoDia(obj).catch(() => {});
    return { versao: novaVer };
  };

  // avisa quando outro aparelho salvar (tempo real)
  // Devolve a função que cancela, igual a antes — mas como o SDK pode ainda estar
  // baixando, a inscrição acontece quando ele chega, e cancelar antes disso impede
  // que ela chegue a abrir.
  N.escutar = (fn) => {
    let desligar = null,
      cancelado = false;
    fs()
      .then(() => {
        if (cancelado) return;
        desligar = META.onSnapshot(
          (d) => d.exists && !d.metadata.hasPendingWrites && fn(d.data().versao || 0),
          () => {},
        );
      })
      .catch(() => {});
    return () => {
      cancelado = true;
      if (desligar) desligar();
      desligar = null;
    };
  };

  /* ---------- log de auditoria ---------- */
  // lista enxuta de campos que mudaram: caminho, antes e depois (cortados)
  function diferencas(a, b) {
    const out = [],
      MAX = 40;
    const curto = (v) => {
      if (v === undefined) return null;
      let s = JSON.stringify(v);
      return s.length > 240 ? s.slice(0, 237) + "…" : s;
    };
    const ehObj = (v) => v && typeof v === "object";
    const id = (x) => (ehObj(x) && (x.id || x.n)) || null;
    function vai(x, y, p, prof) {
      if (out.length >= MAX) return;
      if (JSON.stringify(x) === JSON.stringify(y)) return;
      if (prof > 6 || !ehObj(x) || !ehObj(y) || Array.isArray(x) !== Array.isArray(y)) {
        out.push({ p, a: curto(x), d: curto(y) });
        return;
      }
      if (Array.isArray(x)) {
        // listas com id: compara item a item pelo id
        if (x.every(id) && y.every(id)) {
          const mx = new Map(x.map((i) => [id(i), i])),
            my = new Map(y.map((i) => [id(i), i]));
          for (const [k, v] of my) vai(mx.get(k), v, p + "[" + k + "]", prof + 1);
          for (const [k, v] of mx) if (!my.has(k)) vai(v, undefined, p + "[" + k + "]", prof + 1);
          return;
        }
        if (x.length !== y.length && p.endsWith("historico")) return;
        for (let i = 0; i < Math.max(x.length, y.length); i++)
          vai(x[i], y[i], p + "[" + i + "]", prof + 1);
        return;
      }
      for (const k of new Set([...Object.keys(x), ...Object.keys(y)]))
        vai(x[k], y[k], p ? p + "." + k : k, prof + 1);
    }
    const ign = new Set(["historico", "serie", "atualizado"]);
    const A = a || {},
      B = b || {};
    for (const k of new Set([...Object.keys(A), ...Object.keys(B)]))
      if (!ign.has(k)) vai(A[k], B[k], k, 0);
    return out;
  }
  N.diferencas = diferencas;
  N.listarLog = async (n = 60) => {
    await fs();
    const q = await LOG.orderBy("t", "desc").limit(n).get();
    return q.docs.map((d) => ({ id: d.id, ...d.data() }));
  };

  /* ---------- backups (um por dia, guarda 45) ---------- */
  const dia = () => {
    const d = new Date(),
      p = (x) => String(x).padStart(2, "0");
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  };
  async function gravarBackup(id, obj) {
    await fs();
    const j = JSON.stringify(obj),
      b = db.batch(),
      ref = BKP.doc(id);
    let n = 0;
    for (let i = 0; i < j.length; i += PEDACO, n++)
      b.set(ref.collection("p").doc(String(n)), { j: j.slice(i, i + PEDACO) });
    b.set(ref, { t: Date.now(), tam: j.length, n, quem: quem() });
    await b.commit();
    await META.set({ ultimoBackup: Date.now() }, { merge: true });
    // apaga os mais antigos
    const todos = await BKP.orderBy("t", "desc").get();
    for (const d of todos.docs.slice(45)) {
      const ps = await d.ref.collection("p").get();
      const bb = db.batch();
      ps.docs.forEach((x) => bb.delete(x.ref));
      bb.delete(d.ref);
      await bb.commit();
    }
    return id;
  }
  let bkHoje = "";
  async function backupDoDia(obj) {
    await fs();
    const id = dia();
    if (bkHoje === id) return;
    bkHoje = id;
    const ex = await BKP.doc(id).get();
    if (!ex.exists) await gravarBackup(id, obj);
  }
  N.backup = async () => {
    const r = await N.carregar();
    const id = dia() + "-" + new Date().toTimeString().slice(0, 5).replace(":", "h");
    await gravarBackup(id, JSON.parse(r.data));
    return id;
  };
  N.listarBackups = async () => {
    await fs();
    const q = await BKP.orderBy("t", "desc").limit(45).get();
    return q.docs.map((d) => {
      const x = d.data(),
        t = new Date(x.t);
      return {
        id: d.id,
        quando: t.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }),
        nome: d.id,
        tam: x.tam || 0,
      };
    });
  };
  N.restaurar = async (id) => {
    await fs();
    const ref = BKP.doc(id),
      cab = await ref.get();
    if (!cab.exists) throw new Error("Backup não encontrado");
    const ps = await ref.collection("p").get();
    const j = ps.docs
      .sort((a, b) => +a.id - +b.id)
      .map((d) => d.data().j)
      .join("");
    // guarda o estado atual antes de trocar
    await N.backup();
    const ver = await N.versao();
    const r = await N.salvar(j, ver, ["Backup restaurado: " + id]);
    return { data: j, versao: r.versao };
  };

  /* ---------- notificações push (FCM) ---------- */
  // O SDK de mensagens (40 KB) só é baixado quando alguém liga as notificações,
  // em vez de pesar em toda abertura do app.
  let pMsg = null;
  function carregarMessaging() {
    if (firebase.messaging) return Promise.resolve();
    pMsg ||= new Promise((ok, erro) => {
      const s = document.createElement("script");
      s.src = "js/vendor/firebase-messaging-compat.js";
      s.onload = () => ok();
      s.onerror = () => {
        pMsg = null;
        erro(new Error("Não consegui baixar o módulo de notificações."));
      };
      document.head.appendChild(s);
    });
    return pMsg;
  }
  // Checagem sem o SDK: só o que o navegador oferece.
  N.pushSuportado = () =>
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window;
  N.ativarPush = async () => {
    if (!N.pushSuportado())
      throw new Error(
        /iPhone|iPad/.test(navigator.userAgent)
          ? "No iPhone, primeiro instale o app (Compartilhar › Adicionar à Tela de Início) e abra por lá."
          : "Este navegador não aceita notificações.",
      );
    await fs();
    await carregarMessaging();
    if (!(firebase.messaging.isSupported && (await firebase.messaging.isSupported())))
      throw new Error("Este navegador não aceita notificações.");
    const p = await Notification.requestPermission();
    if (p !== "granted") throw new Error("Notificações não foram permitidas.");
    const reg = await navigator.serviceWorker.ready;
    const token = await firebase.messaging().getToken({
      vapidKey: CFG.vapidKey,
      serviceWorkerRegistration: reg,
    });
    if (!token) throw new Error("Não consegui registrar este aparelho.");
    await TOK.doc(token).set({
      t: Date.now(),
      ua: navigator.userAgent.slice(0, 160),
      quem: quem(),
    });
    try {
      localStorage.setItem("fpsa_push", token);
    } catch {}
    return token;
  };
  N.pushAtivo = () => {
    try {
      return (
        !!localStorage.getItem("fpsa_push") &&
        "Notification" in window &&
        Notification.permission === "granted"
      );
    } catch {
      return false;
    }
  };
  N.desativarPush = async () => {
    await fs();
    let t = "";
    try {
      t = localStorage.getItem("fpsa_push") || "";
      localStorage.removeItem("fpsa_push");
    } catch {}
    if (t) await TOK.doc(t).delete().catch(() => {});
    try {
      await carregarMessaging();
      await firebase.messaging().deleteToken();
    } catch {}
  };
})();
