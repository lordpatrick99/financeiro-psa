/**
 * AlenBank · Avisos das 7h (Google Apps Script)
 *
 * Lê os dados do Firebase (Firestore) e, todo dia às 7h (horário de Fortaleza):
 *   1. manda o e-mail com as parcelas AlenPay que vencem hoje e as atrasadas (com multa e mora do dia);
 *   2. manda a mesma notificação push para os aparelhos com notificação ligada;
 *   3. guarda um backup em JSON no Drive (pasta "Financeiro PSA/Backups Firebase", mantém 60).
 *
 * Instalação (uma vez):
 *   - Projeto > Configurações do projeto > Propriedades do script:
 *       FIREBASE_PROJECT = id do projeto Firebase (ex.: alenbank-xxxxx)
 *       EMAIL_PARA       = e-mail que recebe o aviso (padrão: o seu)
 *   - Rode a função instalar() uma vez e autorize.
 *   - Rode testarAgora() para ver o e-mail e o push na hora.
 *
 * Acesso: usa o seu próprio login Google (dono do projeto Firebase), sem chave de conta de serviço.
 */

const TZ = "America/Fortaleza";
const P = PropertiesService.getScriptProperties();
const PROJ = () => P.getProperty("FIREBASE_PROJECT") || "alenbank-3b4b3";
const BASE = () =>
  "https://firestore.googleapis.com/v1/projects/" + PROJ() + "/databases/(default)/documents/";

/* ---------------- acesso ao Firebase ---------------- */
function req_(url, opt) {
  opt = opt || {};
  const r = UrlFetchApp.fetch(url, {
    method: opt.method || "get",
    contentType: "application/json",
    payload: opt.body ? JSON.stringify(opt.body) : undefined,
    headers: {
      Authorization: "Bearer " + ScriptApp.getOAuthToken(),
      "x-goog-user-project": PROJ(),
    },
    muteHttpExceptions: true,
  });
  const code = r.getResponseCode(),
    txt = r.getContentText();
  if (code >= 300 && !opt.aceita404) throw new Error(code + " " + txt.slice(0, 400));
  return { code: code, json: txt ? JSON.parse(txt) : {} };
}
// valor do Firestore (REST) → JS
function val_(v) {
  if (!v) return null;
  if ("stringValue" in v) return v.stringValue;
  if ("integerValue" in v) return +v.integerValue;
  if ("doubleValue" in v) return v.doubleValue;
  if ("booleanValue" in v) return v.booleanValue;
  if ("nullValue" in v) return null;
  if ("timestampValue" in v) return v.timestampValue;
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(val_);
  if ("mapValue" in v) return campos_(v.mapValue.fields || {});
  return null;
}
function campos_(f) {
  const o = {};
  Object.keys(f || {}).forEach(function (k) {
    o[k] = val_(f[k]);
  });
  return o;
}
function doc_(caminho) {
  const r = req_(BASE() + caminho, { aceita404: true });
  return r.code === 404 ? null : campos_(r.json.fields);
}
// junta as seções (cada uma pode estar em vários pedaços) → objeto com todos os dados
function lerDados() {
  const meta = doc_("alenbank/meta");
  if (!meta) throw new Error("O Firebase ainda não tem dados (alenbank/meta).");
  const obj = {};
  Object.keys(meta.partes || {}).forEach(function (sec) {
    const j = (meta.partes[sec] || [])
      .map(function (id) {
        const d = doc_("alenbank/meta/partes/" + encodeURIComponent(id));
        return (d && d.j) || "";
      })
      .join("");
    if (j) Object.assign(obj, JSON.parse(j));
  });
  return obj;
}
function tokens_() {
  const r = req_(BASE() + "alenbank/meta/tokens?pageSize=50", { aceita404: true });
  return ((r.json && r.json.documents) || []).map(function (d) {
    return d.name.split("/").pop();
  });
}

/* ---------------- regras do AlenPay (iguais às do app) ---------------- */
function hoje_() {
  return Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd");
}
function dias_(a, b) {
  const pa = a.split("-"),
    pb = b.split("-");
  return Math.round(
    (Date.UTC(+pb[0], pb[1] - 1, +pb[2]) - Date.UTC(+pa[0], pa[1] - 1, +pa[2])) / 864e5,
  );
}
function encargos_(k, p, em) {
  const d = Math.max(0, dias_(p.venc, em));
  if (!d) return 0;
  return p.valor * ((+k.multa || 0) / 100) + p.valor * ((+k.mora || 0) / 100) * (d / 30);
}
function brl_(v) {
  const s = (Math.round((+v || 0) * 100) / 100).toFixed(2).split(".");
  return "R$ " + s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ".") + "," + s[1];
}
function fdate_(i) {
  return i ? i.split("-").reverse().join("/") : "";
}
function cobrancas(S, em) {
  em = em || hoje_();
  const A = S.alenpay || {},
    cli = {};
  (A.clientes || []).forEach(function (c) {
    cli[c.id] = c;
  });
  const hojeL = [],
    atrL = [],
    amanhaL = [];
  (A.contratos || []).forEach(function (k) {
    const nome = (cli[k.cli] || {}).nome || "Cliente";
    (k.parcelas || []).forEach(function (p) {
      if (p.pago) return;
      const tot = (k.parcelas || []).length;
      const base = { nome: nome, num: k.num, n: p.n + "/" + tot, venc: p.venc, valor: p.valor, tel: (cli[k.cli] || {}).tel || "" };
      if (p.venc === em) hojeL.push(base);
      else if (p.venc < em) {
        const enc = encargos_(k, p, em);
        atrL.push(Object.assign(base, { dias: dias_(p.venc, em), enc: enc, total: p.valor + enc }));
      } else if (dias_(em, p.venc) === 1) amanhaL.push(base);
    });
  });
  atrL.sort(function (a, b) {
    return b.dias - a.dias;
  });
  return { hoje: hojeL, atrasadas: atrL, amanha: amanhaL };
}

/* ---------------- e-mail ---------------- */
function emailHtml_(c) {
  const lin = function (x, extra) {
    return (
      '<tr><td style="padding:8px 10px;border-bottom:1px solid #eee"><b>' + x.nome + "</b><br><small style=\"color:#666\">" + x.num + " · parcela " + x.n + " · vence " + fdate_(x.venc) + (x.tel ? " · " + x.tel : "") + "</small></td>" +
      '<td style="padding:8px 10px;border-bottom:1px solid #eee;text-align:right;white-space:nowrap">' + extra + "</td></tr>"
    );
  };
  let h = '<div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:auto;color:#0a0a0a">';
  h += '<h2 style="margin:0 0 4px">AlenBank · cobranças de hoje</h2><p style="color:#666;margin:0 0 16px">' + fdate_(hoje_()) + "</p>";
  if (c.hoje.length) {
    h += '<h3 style="margin:16px 0 6px">Vencem hoje (dia de cobrar)</h3><table style="width:100%;border-collapse:collapse">';
    c.hoje.forEach(function (x) {
      h += lin(x, "<b>" + brl_(x.valor) + "</b>");
    });
    h += "</table>";
  }
  if (c.atrasadas.length) {
    const t = c.atrasadas.reduce(function (s, x) { return s + x.total; }, 0);
    h += '<h3 style="margin:18px 0 6px;color:#b42318">Atrasadas · ' + brl_(t) + " com multa e mora</h3><table style=\"width:100%;border-collapse:collapse\">";
    c.atrasadas.forEach(function (x) {
      h += lin(x, '<b style="color:#b42318">' + brl_(x.total) + "</b><br><small style=\"color:#666\">" + x.dias + " dia" + (x.dias > 1 ? "s" : "") + " · " + brl_(x.valor) + " + " + brl_(x.enc) + "</small>");
    });
    h += "</table>";
  }
  if (c.amanha.length) {
    h += '<h3 style="margin:18px 0 6px">Vencem amanhã</h3><table style="width:100%;border-collapse:collapse">';
    c.amanha.forEach(function (x) {
      h += lin(x, brl_(x.valor));
    });
    h += "</table>";
  }
  h += '<p style="margin-top:22px"><a href="https://lordpatrick99.github.io/financeiro-psa/#alenpay" style="background:#0a0a0a;color:#fff;padding:10px 16px;border-radius:10px;text-decoration:none">Abrir o AlenPay</a></p></div>';
  return h;
}

/* ---------------- push (Firebase Cloud Messaging) ---------------- */
function textoPush_(c) {
  const partes = [];
  if (c.hoje.length) partes.push(c.hoje.length + " vence" + (c.hoje.length > 1 ? "m" : "") + " hoje (" + brl_(c.hoje.reduce(function (s, x) { return s + x.valor; }, 0)) + ")");
  if (c.atrasadas.length) partes.push(c.atrasadas.length + " atrasada" + (c.atrasadas.length > 1 ? "s" : "") + " (" + brl_(c.atrasadas.reduce(function (s, x) { return s + x.total; }, 0)) + " c/ encargos)");
  const nomes = c.hoje.concat(c.atrasadas).map(function (x) { return x.nome.split(" ")[0]; });
  const uniq = nomes.filter(function (n, i) { return nomes.indexOf(n) === i; }).slice(0, 4);
  return {
    titulo: c.atrasadas.length ? "AlenPay · cobranças em atraso" : "AlenPay · dia de cobrar",
    corpo: partes.join(" · ") + (uniq.length ? " — " + uniq.join(", ") : ""),
  };
}
function enviarPush(titulo, corpo, url) {
  const toks = tokens_();
  let ok = 0;
  toks.forEach(function (t) {
    const r = req_("https://fcm.googleapis.com/v1/projects/" + PROJ() + "/messages:send", {
      method: "post",
      aceita404: true,
      body: {
        message: {
          token: t,
          data: { titulo: titulo, corpo: corpo, url: url || "./#alenpay", tag: "alenpay-" + hoje_() },
          webpush: { headers: { Urgency: "high", TTL: "86400" } },
        },
      },
    });
    if (r.code < 300) ok++;
    else if (r.code === 404 || /UNREGISTERED|INVALID_ARGUMENT/.test(JSON.stringify(r.json)))
      req_(BASE() + "alenbank/meta/tokens/" + encodeURIComponent(t), { method: "delete", aceita404: true });
  });
  return ok + "/" + toks.length;
}

/* ---------------- backup no Drive ---------------- */
function pasta_() {
  const nome = "Financeiro PSA";
  const it = DriveApp.getFoldersByName(nome);
  const raiz = it.hasNext() ? it.next() : DriveApp.createFolder(nome);
  const it2 = raiz.getFoldersByName("Backups Firebase");
  return it2.hasNext() ? it2.next() : raiz.createFolder("Backups Firebase");
}
function backupDrive(S) {
  const f = pasta_();
  const nome = "alenbank-" + Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd") + ".json";
  const ex = f.getFilesByName(nome);
  while (ex.hasNext()) ex.next().setTrashed(true);
  f.createFile(nome, JSON.stringify(S), "application/json");
  const todos = [];
  const it = f.getFiles();
  while (it.hasNext()) todos.push(it.next());
  todos
    .sort(function (a, b) { return b.getDateCreated() - a.getDateCreated(); })
    .slice(60)
    .forEach(function (x) { x.setTrashed(true); });
  return nome;
}

/* ---------------- o que roda às 7h ---------------- */
function avisoDiario() {
  if (!PROJ()) P.setProperty("FIREBASE_PROJECT", "alenbank-3b4b3");
  const S = lerDados();
  try {
    backupDrive(S);
  } catch (e) {
    console.warn("backup", e);
  }
  const c = cobrancas(S);
  if (!c.hoje.length && !c.atrasadas.length) return "nada para cobrar hoje";
  const para = P.getProperty("EMAIL_PARA") || Session.getEffectiveUser().getEmail();
  const assunto =
    "AlenPay · " +
    (c.hoje.length ? c.hoje.length + " vence" + (c.hoje.length > 1 ? "m" : "") + " hoje" : "") +
    (c.hoje.length && c.atrasadas.length ? " · " : "") +
    (c.atrasadas.length ? c.atrasadas.length + " atrasada" + (c.atrasadas.length > 1 ? "s" : "") : "");
  MailApp.sendEmail({ to: para, subject: assunto, htmlBody: emailHtml_(c), name: "AlenBank" });
  const t = textoPush_(c);
  const r = enviarPush(t.titulo, t.corpo, "./#alenpay");
  return "e-mail enviado · push " + r;
}

/* ---------------- instalação e testes ---------------- */
function instalar() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === "avisoDiario") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("avisoDiario").timeBased().everyDays(1).atHour(7).inTimezone(TZ).create();
  let msg = "Instalado: roda todo dia às 7h.";
  try {
    const S = lerDados();
    msg += " Dados lidos: " + ((S.alenpay && S.alenpay.contratos) || []).length + " contratos AlenPay.";
  } catch (e) {
    msg += " (Firebase ainda vazio: " + e.message + ")";
  }
  console.log(msg);
  return msg;
}
function testarAgora() {
  console.log(avisoDiario());
}
function testarPush() {
  console.log(enviarPush("AlenBank", "Notificações funcionando neste aparelho ✓", "./"));
}
