/* Financeiro PSA · cálculos puros (sem tela, sem rede).
 * Tudo aqui recebe os dados por parâmetro e devolve números ou objetos,
 * para poder ser testado fora do navegador (veja tests/calculos.test.mjs).
 * Carregado antes do app.js; expõe window.FC. */
(function (root) {
  const pad = (n) => String(n).padStart(2, "0");
  const ymk = (y, m) => y + "-" + pad(m + 1); // m começa em 0
  const r2 = (v) => Math.round(v * 100) / 100;
  const sum = (a, f) => a.reduce((s, x) => s + (f(x) || 0), 0);

  /* ---------- datas configuráveis (antes fixas no código) ---------- */
  // jurosDesde: primeiro mês em que os juros mensais passam a ser cobrados.
  // atrasosDesde: a partir de que mês o app procura lançamentos atrasados.
  const CFG_PADRAO = { jurosDesde: "2027-01", atrasosDesde: "2026-12" };
  const cfgDe = (S) => ({ ...CFG_PADRAO, ...((S && S.cfg) || {}) });

  const nextM = (d, hoje) => {
    let [y, m] = String(d || hoje)
      .slice(0, 7)
      .split("-")
      .map(Number);
    return m === 12 ? y + 1 + "-01" : y + "-" + pad(m + 1);
  };
  const prevM = (k) => {
    const [y, m] = k.split("-").map(Number);
    return m === 1 ? y - 1 + "-12" : y + "-" + pad(m - 1);
  };
  const mDiff = (a, b) => {
    const [ay, am] = a.split("-").map(Number),
      [by, bm] = b.split("-").map(Number);
    return (by - ay) * 12 + (bm - am);
  };
  const addM = (k, n) => {
    let [y, m] = k.split("-").map(Number);
    m += n;
    while (m > 12) {
      m -= 12;
      y++;
    }
    while (m < 1) {
      m += 12;
      y--;
    }
    return y + "-" + pad(m);
  };

  /* ---------- empréstimos ---------- */
  const tx = (e, taxaPadrao) =>
    e.taxa != null && e.taxa !== "" ? +e.taxa : taxaPadrao;
  const jur = (e, taxaPadrao) => r2((+e.valor || 0) * tx(e, taxaPadrao));
  const desde = (e, cfg, hoje) => {
    const d = e.juroDesde || nextM(e.data, hoje);
    return d < cfg.jurosDesde ? cfg.jurosDesde : d;
  };
  function dueOn(e, y, m, S, hoje) {
    const key = ymk(y, m),
      cfg = cfgDe(S);
    if (
      e.mensal === false ||
      key < desde(e, cfg, hoje) ||
      (e.jurosAte && key > e.jurosAte) ||
      (e.exclJ && e.exclJ[key])
    )
      return null;
    const dia = +(e.data || "").slice(8, 10) || 1,
      dim = new Date(y, m + 1, 0).getDate(),
      pv = e.pagos && e.pagos[key];
    return {
      e,
      key,
      date: key + "-" + pad(Math.min(dia, dim)),
      valor: pv != null ? pv : jur(e, S.taxa),
      pago: pv != null,
    };
  }

  /* ---------- lançamentos (únicos, fixos e parcelados) ---------- */
  function lancOcc(l, y, m) {
    const key = ymk(y, m),
      diff = mDiff(l.data.slice(0, 7), key);
    let tag = "";
    if (l.rec === "fixo") {
      if (diff < 0 || (l.fim && key > l.fim)) return null;
      tag = "fixo";
    } else if (l.rec === "parc") {
      const n = +l.parcN || 1;
      if (diff < 0 || diff >= n) return null;
      const o = +l.parcOff || 0;
      tag = diff + 1 + o + "/" + (n + o);
    } else if (diff !== 0) return null;
    if (l.excl && l.excl[key]) return null;
    const dia = +l.dia || +l.data.slice(8, 10),
      dim = new Date(y, m + 1, 0).getDate(),
      pv =
        l.pagos && l.pagos[key] != null ? l.pagos[key] : l.h ? +l.valor : null;
    return {
      src: "l",
      l,
      id: l.id,
      key,
      date: key + "-" + pad(Math.min(dia, dim)),
      tipo: l.tipo,
      desc: l.desc,
      valor:
        pv != null ? pv : l.ovr && l.ovr[key] != null ? +l.ovr[key] : +l.valor,
      ovr: !!(l.ovr && l.ovr[key] != null),
      pago: pv != null,
      cat: l.cat || "",
      tag,
    };
  }

  /* ---------- painel: posição do dinheiro ---------- */
  function calc(S) {
    const inv = S.investimentos,
      emp = S.emprestimos.filter((e) => !e.encerrado);
    const pat = sum(inv, (x) => +x.patrick),
      jurI = sum(inv, (x) => +x.juros);
    const por = (k, f) => sum(inv.filter((x) => x.tipo === k), f);
    const empV = sum(emp, (x) => +x.valor),
      empJ = sum(
        emp.filter((x) => x.mensal !== false),
        (x) => jur(x, S.taxa),
      );
    const cdb = por("cdb", (x) => (+x.patrick || 0) + (+x.juros || 0)),
      imovel = por("imovel", (x) => +x.patrick),
      imovelTot = por("imovel", (x) => (+x.patrick || 0) + (+x.juros || 0)),
      outro = por("outro", (x) => +x.patrick),
      banco = S.aportado - pat - empV;
    return {
      pat,
      jur: jurI,
      cdb,
      imovel,
      outro,
      empV,
      empJ,
      banco,
      // Patrimônio = o que está livre + o que está aplicado (CDBs e imóveis,
      // com Dinheiro Juros) + o que está emprestado. Reposição é gasto, não entra.
      patrimonio: Math.max(banco, 0) + cdb + imovelTot + empV,
      ca: sum(S.ca, (x) => (+x.angelica || 0) + (+x.cleber || 0)),
    };
  }

  /* ---------- indicadores de resultado (novos) ---------- */
  // juros de um mês: quanto estava previsto e quanto entrou
  function jurosMes(S, k, hoje) {
    const [y, m] = k.split("-").map(Number);
    let prev = 0,
      rec = 0,
      n = 0,
      nRec = 0;
    S.emprestimos.forEach((e) => {
      const ev = dueOn(e, y, m - 1, S, hoje);
      if (!ev) return;
      n++;
      prev += ev.pago ? +ev.valor : jur(e, S.taxa);
      if (ev.pago) {
        rec += +ev.valor || 0;
        nRec++;
      }
    });
    return {
      previsto: r2(prev),
      recebido: r2(rec),
      n,
      nRec,
      pct: prev ? rec / prev : null,
    };
  }
  // juros em atraso (só juros de empréstimo): valor, quantidade e dias médios
  function inadimplencia(S, hoje) {
    const cfg = cfgDe(S),
      cur = hoje.slice(0, 7);
    let k = cfg.atrasosDesde,
      valor = 0,
      n = 0,
      dias = 0;
    const pessoas = new Set();
    for (let i = 0; i < 240 && k <= cur; i++, k = addM(k, 1)) {
      const [y, m] = k.split("-").map(Number);
      S.emprestimos.forEach((e) => {
        const ev = dueOn(e, y, m - 1, S, hoje);
        if (!ev || ev.pago || ev.date >= hoje) return;
        valor += +ev.valor || 0;
        n++;
        pessoas.add(e.quem);
        dias += Math.round(
          (new Date(hoje + "T12:00") - new Date(ev.date + "T12:00")) / 864e5,
        );
      });
    }
    return {
      valor: r2(valor),
      n,
      pessoas: pessoas.size,
      diasMedio: n ? Math.round(dias / n) : 0,
    };
  }
  // taxa média contratada (ponderada pelo valor) e quanto o maior devedor concentra
  function carteira(S) {
    const emp = S.emprestimos.filter((e) => !e.encerrado),
      tot = sum(emp, (x) => +x.valor),
      comJ = emp.filter((x) => x.mensal !== false),
      totJ = sum(comJ, (x) => +x.valor),
      jm = sum(comJ, (x) => jur(x, S.taxa));
    const pp = {};
    emp.forEach((e) => (pp[e.quem] = (pp[e.quem] || 0) + (+e.valor || 0)));
    const top = Object.entries(pp).sort((a, b) => b[1] - a[1])[0] || ["", 0];
    return {
      total: r2(tot),
      jurosMes: r2(jm),
      taxaMedia: totJ ? jm / totJ : 0,
      maior: top[0],
      maiorValor: r2(top[1]),
      concentracao: tot ? top[1] / tot : 0,
      pessoas: Object.keys(pp).length,
    };
  }
  // fluxo de caixa de um mês a partir das ocorrências (receitas − despesas)
  function fluxo(occ) {
    let r = 0,
      d = 0;
    occ.forEach((x) => {
      if (x.src === "s" || x.src === "v") return;
      if (x.tipo === "d") d += +x.valor || 0;
      else r += +x.valor || 0;
    });
    return { receitas: r2(r), despesas: r2(d), resultado: r2(r - d) };
  }

  /* ---------- Fatura Santander em Negócios ----------
   * Antes do dia 05 do mês da fatura, Negócios mostra a previsão pelo Máximo do quadro
   * do cartão (Máximo − contas, que é o que sobra para o Patrick quando o máximo é todo usado),
   * nunca abaixo do Patrick já lançado. A partir do dia 05, passa a valer o valor exato da
   * linha Patrick (se o Total do mês já estiver preenchido). Sem Máximo, vale o Patrick, como antes.
   * m: quadro do mês · k: "aaaa-mm" · hoje: "aaaa-mm-dd" · pat: valor da linha Patrick. */
  const SANT_DIA = 5;
  function santAlvo(m, k, hoje, pat) {
    if (!m) return null;
    const temPat = !!(+m.total || m.patrick != null),
      max = +m.max || 0,
      dia = k + "-" + pad(SANT_DIA);
    if (temPat && hoje >= dia) return { v: r2(+pat || 0), modo: "exato", dia };
    if (max) {
      const prev = r2(max - sum(m.contas || [], (c) => +c.v));
      return { v: r2(Math.max(prev, temPat ? +pat || 0 : 0)), modo: "previsao", dia };
    }
    if (temPat) return { v: r2(+pat || 0), modo: "exato", dia };
    return null;
  }

  /* ---------- exportação CSV (Excel em português: ponto e vírgula) ---------- */
  const csvCel = (v) => {
    if (typeof v === "number") return String(r2(v)).replace(".", ",");
    const s = String(v ?? "");
    return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const csv = (linhas) =>
    "﻿" + linhas.map((l) => l.map(csvCel).join(";")).join("\r\n");

  const FC = {
    pad,
    ymk,
    r2,
    nextM,
    prevM,
    mDiff,
    addM,
    CFG_PADRAO,
    cfgDe,
    tx,
    jur,
    desde,
    dueOn,
    lancOcc,
    calc,
    jurosMes,
    inadimplencia,
    carteira,
    fluxo,
    csv,
    SANT_DIA,
    santAlvo,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = FC;
  else root.FC = FC;
})(typeof window !== "undefined" ? window : globalThis);
