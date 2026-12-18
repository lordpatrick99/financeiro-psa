/**
 * AlenBank · Avisos das 7h (Google Apps Script)
 *
 * Lê os dados do Firebase (Firestore) e, todo dia às 7h (horário de Fortaleza):
 *   1. manda o resumo do dia por push (e por e-mail só quando há algo atrasado): o que vence hoje (juros, Negócios, AlenPay),
 *      o que está atrasado (AlenPay com multa e mora do dia) e quanto ainda pode gastar no cartão;
 *   2. as contas são as mesmas do app (lê o js/calculos.js publicado);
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

/* ---------------- resumo do dia (mesmas contas do app: js/calculos.js publicado) ---------------- */
let FC_ = null;
function fc_() {
  if (FC_) return FC_;
  const code = UrlFetchApp.fetch("https://lordpatrick99.github.io/financeiro-psa/js/calculos.js").getContentText();
  const g = {};
  new Function("window", "module", code)(g, undefined);
  FC_ = g.FC;
  return FC_;
}
const MESES_ = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const soma_ = (a, f) => (a || []).reduce(function (t, x) { return t + (+f(x) || 0); }, 0);
// quadro do mês do cartão (herda Máximo e contas do mês anterior, como o app)
function quadro_(C, k, FC) {
  const M = (C && C.meses) || {};
  if (M[k]) return M[k];
  for (let i = 1; i <= 24; i++) {
    const p = M[FC.addM(k, -i)];
    if (p && (p.max || p.contas)) return { total: 0, ded: [], max: p.max || 0, contas: p.contas || [] };
  }
  return { total: 0, ded: [], max: 0, contas: [] };
}
function limite_(S, em, FC) {
  const C = S.cartao;
  if (!C) return null;
  const k = C.mbBase || em.slice(0, 7),
    m = quadro_(C, k, FC),
    max = +m.max || 0;
  if (!max) return null;
  const ded = soma_(m.ded, function (d) { return d.v; });
  const pat = m.patrick != null && !(m.ded && m.ded.length) && !m.edit ? +m.patrick : (+m.total || 0) - ded;
  const contas = soma_(m.contas, function (c) { return c.v; });
  const usado = pat + contas,
    resta = max - usado;
  return { mes: MESES_[+k.slice(5) - 1], max: max, pat: pat, contas: contas, usado: usado, resta: resta, pct: Math.round((resta / max) * 100) };
}
// juros de empréstimo e lançamentos de Negócios: o que vence hoje e o que está atrasado
function agenda_(S, em, FC) {
  const cfg = FC.cfgDe(S),
    cur = em.slice(0, 7),
    hoje = [],
    atr = [];
  const ocorr = function (k) {
    const y = +k.slice(0, 4), m = +k.slice(5) - 1, o = [];
    (S.lanc || []).forEach(function (l) {
      const x = FC.lancOcc(l, y, m);
      if (x) o.push({ desc: x.desc, valor: +x.valor || 0, date: x.date, pago: x.pago, tipo: x.tipo === "r" ? "receber" : "pagar" });
    });
    (S.emprestimos || []).forEach(function (e) {
      if (e.encerrado) return;
      const ev = FC.dueOn(e, y, m, S, em);
      if (ev) o.push({ desc: "Juros · " + e.quem, valor: +ev.valor || 0, date: ev.date, pago: ev.pago, tipo: "receber" });
    });
    return o;
  };
  ocorr(cur).forEach(function (x) { if (!x.pago && x.date === em) hoje.push(x); });
  for (let k = cfg.atrasosDesde, i = 0; i < 240 && k <= cur; i++, k = FC.addM(k, 1))
    ocorr(k).forEach(function (x) {
      if (!x.pago && x.date < em && x.date >= cfg.atrasosDesde + "-01") atr.push(Object.assign(x, { dias: dias_(x.date, em) }));
    });
  return { hoje: hoje, atrasados: atr };
}
function resumoDia(S, em) {
  em = em || hoje_();
  const FC = fc_();
  const ap = cobrancas(S, em),
    ag = agenda_(S, em, FC);
  const hoje = ag.hoje.concat(ap.hoje.map(function (x) { return { desc: "AlenPay · " + x.nome + " " + x.n, valor: x.valor, date: x.venc, tipo: "receber", tel: x.tel }; }));
  const atr = ag.atrasados.concat(ap.atrasadas.map(function (x) { return { desc: "AlenPay · " + x.nome + " " + x.n, valor: x.total, date: x.venc, dias: x.dias, tipo: "receber", enc: x.enc, tel: x.tel }; }));
  atr.sort(function (a, b) { return b.dias - a.dias; });
  return { em: em, hoje: hoje, atrasados: atr, limite: limite_(S, em, FC) };
}

/* ---------------- textos (push curto, e-mail completo) ---------------- */
function textoPush_(r) {
  const L = r.limite,
    tH = soma_(r.hoje, function (x) { return x.valor; }),
    tA = soma_(r.atrasados, function (x) { return x.valor; });
  const titulo = r.atrasados.length
    ? "AlenBank · " + brl_(tA) + " em atraso"
    : r.hoje.length
      ? "AlenBank · vence hoje " + brl_(tH)
      : L
        ? "AlenBank · pode gastar " + L.pct + "%"
        : "AlenBank · tudo em dia";
  const linhas = [];
  if (r.hoje.length) linhas.push("Hoje: " + r.hoje.map(function (x) { return x.desc.replace(/^Juros · /, "") + " " + brl_(x.valor); }).slice(0, 3).join(", "));
  if (r.atrasados.length) linhas.push("Atrasado: " + r.atrasados.length + " (" + brl_(tA) + ")");
  if (!r.hoje.length && !r.atrasados.length) linhas.push("Nada vencendo hoje e nada atrasado.");
  if (L) linhas.push("Cartão " + L.mes + ": pode gastar " + brl_(L.resta) + " · " + L.pct + "% (usado " + brl_(L.usado) + " de " + brl_(L.max) + ")");
  return { titulo: titulo, corpo: linhas.join("\n") };
}
function emailHtml_(r) {
  const L = r.limite;
  const lin = function (x, extra) {
    return '<tr><td style="padding:8px 10px;border-bottom:1px solid #eee"><b>' + x.desc + '</b><br><small style="color:#666">' + (x.tipo === "pagar" ? "pagar" : "receber") + " · " + fdate_(x.date) + (x.tel ? " · " + x.tel : "") + "</small></td>" +
      '<td style="padding:8px 10px;border-bottom:1px solid #eee;text-align:right;white-space:nowrap">' + extra + "</td></tr>";
  };
  let h = '<div style="font-family:Inter,Arial,sans-serif;max-width:560px;color:#0a0a0a">';
  if (!r.hoje.length && !r.atrasados.length) h += '<p style="color:#444">Nenhum juro ou parcela vencendo hoje e nada atrasado.</p>';
  if (r.hoje.length) {
    h += '<h3 style="margin:16px 0 6px">Vence hoje</h3><table style="width:100%;border-collapse:collapse">';
    r.hoje.forEach(function (x) { h += lin(x, "<b>" + brl_(x.valor) + "</b>"); });
    h += "</table>";
  }
  if (r.atrasados.length) {
    h += '<h3 style="margin:18px 0 6px;color:#b42318">Atrasado · ' + brl_(soma_(r.atrasados, function (x) { return x.valor; })) + "</h3><table style=\"width:100%;border-collapse:collapse\">";
    r.atrasados.forEach(function (x) { h += lin(x, '<b style="color:#b42318">' + brl_(x.valor) + '</b><br><small style="color:#666">' + x.dias + " dia" + (x.dias > 1 ? "s" : "") + (x.enc ? " · c/ " + brl_(x.enc) + " de multa e mora" : "") + "</small>"); });
    h += "</table>";
  }
  if (L) {
    const cor = L.pct < 10 ? "#b42318" : L.pct < 30 ? "#b45309" : "#0a7a3d",
      uso = Math.max(0, Math.min(100, 100 - L.pct));
    h += '<h3 style="margin:20px 0 4px">Limite de gastos (fatura de ' + L.mes + ")</h3>";
    h += '<p style="margin:0 0 8px;font-size:22px;font-weight:600;color:' + cor + '">' + (L.resta >= 0 ? "Ainda pode gastar " + brl_(L.resta) : "Passou " + brl_(-L.resta) + " do máximo") + " · " + L.pct + "%</p>";
    h += '<div style="height:10px;background:#e5e7eb;border-radius:6px;overflow:hidden"><div style="height:10px;width:' + uso + "%;background:" + cor + '"></div></div>';
    h += '<p style="color:#555;font-size:13px;margin:6px 0 0">Usado ' + brl_(L.usado) + " de " + brl_(L.max) + " (Patrick " + brl_(L.pat) + " + contas " + brl_(L.contas) + ")</p>";
  }
  h += '<p style="margin-top:22px"><a href="https://lordpatrick99.github.io/financeiro-psa/">Abrir o app</a></p></div>';
  return h;
}

/* ---------------- push (Firebase Cloud Messaging) ---------------- */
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
          data: { titulo: titulo, corpo: corpo, url: url || "./", tag: "resumo-" + hoje_() },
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

/* ---------------- o que roda às 7h: resumo todo dia (push + e-mail) ---------------- */
function enviarResumo_(S, em, prefixo) {
  const r = resumoDia(S, em),
    t = textoPush_(r);
  const para = P.getProperty("EMAIL_PARA") || Session.getEffectiveUser().getEmail();
  const assunto = (prefixo || "") + t.titulo.replace(/^AlenBank · /, "AlenBank: ");
  // push todo dia; e-mail só quando há algo atrasado (fica o registro completo da cobrança)
  let mail = "sem e-mail (nada atrasado)";
  if (r.atrasados.length) {
    MailApp.sendEmail({ to: para, subject: assunto, htmlBody: emailHtml_(r), name: "AlenBank" });
    mail = "e-mail enviado";
  }
  const p = enviarPush((prefixo || "") + t.titulo, t.corpo, r.atrasados.length || r.hoje.length ? "./#alenpay" : "./#cartao");
  return mail + " · push " + p + " · " + t.titulo + " | " + t.corpo.replace(/\n/g, " | ");
}
function avisoDiario() {
  const S = lerDados();
  try {
    backupDrive(S);
  } catch (e) {
    console.warn("backup", e);
  }
  return enviarResumo_(S, hoje_(), "");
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
// manda agora o resumo de hoje (push + e-mail), marcado como teste
function testarAgora() {
  console.log(enviarResumo_(lerDados(), hoje_(), "[Teste] "));
}
// manda agora o resumo que vai chegar amanhã às 7h (com os dados reais)
function simularAmanha() {
  const am = Utilities.formatDate(new Date(Date.now() + 864e5), TZ, "yyyy-MM-dd");
  console.log(enviarResumo_(lerDados(), am, "[Simulação amanhã] "));
}
function testarPush() {
  console.log(enviarPush("AlenBank", "Notificações funcionando neste aparelho ✓", "./"));
}
