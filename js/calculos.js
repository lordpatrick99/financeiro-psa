/* Financeiro PSA · cálculos puros (sem tela, sem rede).
 * Tudo aqui recebe os dados por parâmetro e devolve números ou objetos,
 * para poder ser testado fora do navegador (veja tests/calculos.test.mjs).
 * Carregado antes do app.js; expõe window.FC. */
(function (root) {
  const pad = (n) => String(n).padStart(2, "0");
  const ymk = (y, m) => y + "-" + pad(m + 1); // m começa em 0
  const r2 = (v) => Math.round(v * 100) / 100;
  const sum = (a, f) => a.reduce((s, x) => s + (f(x) || 0), 0);


  /* ---------- fatura do cartão: ler PDF / CSV / Excel e categorizar ---------- */
  // valor no formato brasileiro ("1.234,56", "-45,90", "45,90-", "R$ 10,00") ou número
  const valorBR = (v) => {
    if (typeof v === "number") return v;
    let s = String(v ?? "").replace(/\s|R\$|US\$/g, "");
    if (!s) return NaN;
    let neg = /^-|-$|^\(.*\)$/.test(s);
    s = s.replace(/[-()]/g, "");
    if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
    const n = parseFloat(s);
    return isFinite(n) ? (neg ? -n : n) : NaN;
  };
  // data "dd/mm", "dd/mm/aa", "dd/mm/aaaa", "aaaa-mm-dd" ou número de série do Excel → aaaa-mm-dd
  // ref (aaaa-mm) = mês da fatura: compras de meses "depois" dele são do ano anterior
  const dataFat = (v, ref) => {
    if (typeof v === "number" && v > 20000) {
      const d = new Date(Math.round((v - 25569) * 86400000));
      return d.toISOString().slice(0, 10);
    }
    const s = String(v ?? "").trim();
    let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return m[0];
    m = s.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/);
    if (!m) return "";
    const ry = +String(ref).slice(0, 4),
      rm = +String(ref).slice(5, 7);
    let y = m[3] ? +m[3] : ry;
    if (y < 100) y += 2000;
    if (!m[3] && +m[2] > rm) y = ry - 1;
    return y + "-" + pad(+m[2]) + "-" + pad(+m[1]);
  };
  // tira "02/10", "PARC 02/10", "PARCELA 2 DE 10" do fim da descrição
  const PARC = /\s*(?:-\s*)?(?:PARC(?:ELA)?\.?\s*)?(\d{1,2})\s*(?:\/|DE)\s*(\d{1,2})\s*$/i;
  const limpaFat = (desc) => {
    let d = String(desc || "").replace(/\s+/g, " ").trim(),
      pa = 1,
      pn = 1;
    const m = d.match(PARC);
    if (m && +m[2] >= +m[1] && +m[2] > 1 && +m[2] <= 48) {
      pa = +m[1];
      pn = +m[2];
      d = d.slice(0, m.index).trim();
    }
    // valor em dólar que sobrou no fim da descrição
    d = d.replace(/\s+-?\d{1,3}(?:\.\d{3})*,\d{2}$/, "").trim();
    return { desc: d, pa, pn };
  };
  const IGNORA =
    /^(pagamento|pagto|pgto|saldo|total|limite|valor total|resumo|encargos|juros do rotativo|iof do rotativo|cr[eé]dito rotativo|vencimento|melhor data)/i;
  // linhas de texto (do PDF) → lançamentos. Aceita duas colunas na mesma linha.
  const RX_LIN =
    /(\d{2}\/\d{2})\s+(.+?)\s+(-?\s?(?:R\$\s?)?\d{1,3}(?:\.\d{3})*,\d{2}-?)(?=\s+\d{2}\/\d{2}\s|\s*$)/g;
  const RX_TIT = /^@?\s*([A-ZÀ-Ú][A-ZÀ-Ú .']{3,}?)\s*[-–]\s*(?:\d{4}|[X*]{4}|final\s*\d{4})/i;
  function faturaTexto(linhas, ref) {
    const out = [];
    let tit = "";
    for (const raw of linhas) {
      const l = String(raw || "").replace(/\s+/g, " ").trim();
      if (!l) continue;
      const t = l.match(RX_TIT);
      if (t && !/\d{2}\/\d{2}\s/.test(l.slice(0, 6))) {
        tit = t[1].trim();
        continue;
      }
      RX_LIN.lastIndex = 0;
      let m;
      while ((m = RX_LIN.exec(l))) {
        const v = valorBR(m[3]);
        if (!isFinite(v) || !v) continue;
        const c = limpaFat(m[2]);
        if (!c.desc || IGNORA.test(c.desc)) continue;
        out.push({ data: dataFat(m[1], ref), ...c, valor: r2(v), tit });
      }
    }
    return out;
  }
  // tabela (CSV/Excel) → lançamentos. Acha sozinho a linha de cabeçalho e as colunas.
  function faturaTabela(rows, ref) {
    const norm = (x) =>
      String(x ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
    let h = -1,
      cD = -1,
      cS = -1,
      cV = -1,
      cP = -1;
    for (let i = 0; i < Math.min(rows.length, 40) && h < 0; i++) {
      const r = (rows[i] || []).map(norm);
      const d = r.findIndex((x) => /^data\b|^dt\b/.test(x)),
        v = r.findIndex((x) => /valor.*(r\$|real|brl)|^valor$|^valor \(r\$\)|^r\$$/.test(x)),
        v2 = r.findIndex((x) => /valor/.test(x));
      if (d >= 0 && (v >= 0 || v2 >= 0)) {
        h = i;
        cD = d;
        cV = v >= 0 ? v : v2;
        cS = r.findIndex((x) => /descri|hist|estabelec|lancamento|estab|loja|compra/.test(x));
        cP = r.findIndex((x) => /parcela/.test(x));
        if (cS < 0) cS = r.findIndex((_, j) => j !== cD && j !== cV);
      }
    }
    if (h < 0) return [];
    const out = [];
    for (const r of rows.slice(h + 1)) {
      if (!r || !r.length) continue;
      const data = dataFat(r[cD], ref),
        v = valorBR(r[cV]);
      if (!data || !isFinite(v) || !v) continue;
      let c = limpaFat(r[cS]);
      if (cP >= 0 && r[cP]) {
        const m = String(r[cP]).match(/(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})/i);
        if (m && +m[2] >= +m[1]) c = { ...c, pa: +m[1], pn: +m[2] };
      }
      if (!c.desc || IGNORA.test(c.desc)) continue;
      out.push({ data, ...c, valor: r2(v), tit: "" });
    }
    return out;
  }
  // CSV simples (separador ; ou , e aspas)
  function csvLer(txt) {
    const L = String(txt || "").replace(/^\uFEFF/, "").split(/\r?\n/);
    const sep = (L.slice(0, 10).join("").match(/;/g) || []).length >= (L.slice(0, 10).join("").match(/,/g) || []).length / 2 ? ";" : ",";
    return L.map((l) => {
      const r = [];
      let cur = "",
        q = false;
      for (let i = 0; i < l.length; i++) {
        const ch = l[i];
        if (q) {
          if (ch === '"' && l[i + 1] === '"') (cur += '"'), i++;
          else if (ch === '"') q = false;
          else cur += ch;
        } else if (ch === '"') q = true;
        else if (ch === sep) r.push(cur), (cur = "");
        else cur += ch;
      }
      r.push(cur);
      return r;
    });
  }
  // chave para comparar descrições ("IFOOD *IFOOD 02/03" ≈ "Ifood *ifood")
  const chaveFat = (s) =>
    String(s || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z]+/g, " ")
      .trim();
  // regras padrão de categoria (o Patrick edita na tela)
  const REGRAS_PADRAO = [
    ["ifood|rappi|ze delivery|restaurante|lanchonete|pizzaria|burger|mcdonald|bk |padaria", "Alimentação"],
    ["mercado|supermerc|atacad|assai|carrefour|pao de acucar|hortifruti", "Mercado"],
    ["uber|99 |99app|99pop|cabify|metro|onibus|estacion|sem parar|conectcar|veloe", "Transporte"],
    ["posto|shell|ipiranga|petrobras|br mania|combust", "Combustível"],
    ["netflix|spotify|disney|prime video|amazon prime|youtube|hbo|max |globoplay|deezer|apple.com|google one|icloud|chatgpt|openai|claude", "Assinaturas"],
    ["farmac|drogasil|droga raia|raia|pague menos|panvel|drogaria|hospital|clinica|laborat|odonto", "Saúde"],
    ["amazon|mercadolivre|mercado livre|shopee|magalu|magazine|americanas|aliexpress|shein|casas bahia", "Compras online"],
    ["vivo|claro|tim |oi |net |internet|energia|enel|coelce|cagece|agua", "Contas da casa"],
    ["anuidade|tarifa|iof|seguro cartao", "Tarifas"],
    ["hotel|airbnb|booking|latam|gol |azul |decolar|passagem", "Viagem"],
    ["academia|smartfit|smart fit|bluefit|selfit", "Academia"],
    ["cinema|ingresso|sympla|eventim|bar |show", "Lazer"],
  ].map(([t, cat]) => ({ t, cat }));
  // primeira regra que bate (por trecho da descrição; "|" separa alternativas)
  function regraDe(desc, regras) {
    const k = " " + chaveFat(desc) + " ";
    for (const r of regras || []) {
      const alts = String(r.t || "")
        .split("|")
        .map((x) => chaveFat(x))
        .filter(Boolean);
      if (alts.some((a) => k.includes(" " + a) || k.includes(a + " ") || k.includes(a)))
        return r;
    }
    return null;
  }
  // marca o que já existe no cartão (mesma loja, valor e parcela), sugere a categoria
  // e devolve em ordem de data. A pessoa fica em branco.
  function prepararFatura(lin, itensDoMes, regras, todos) {
    const usados = new Set();
    const hist = new Map();
    for (const i of todos || []) {
      const k = chaveFat(limpaFat(i.desc).desc);
      if (k && i.cat) hist.set(k, { cat: i.cat });
    }
    return lin.map((x) => {
      const k = chaveFat(x.desc);
      const ex = (itensDoMes || []).find(
        (i) =>
          !usados.has(i.id) &&
          Math.abs((+i.valor || 0) - x.valor) < 0.011 &&
          (+i.pn || 1) === x.pn &&
          (i.pAt ?? i.pa) === x.pa &&
          (chaveFat(limpaFat(i.desc).desc) === k ||
            chaveFat(limpaFat(i.desc).desc).startsWith(k.slice(0, 6)) ||
            k.startsWith(chaveFat(limpaFat(i.desc).desc).slice(0, 6))),
      );
      if (ex) usados.add(ex.id);
      const rg = regraDe(x.desc, regras),
        h = hist.get(k);
      return {
        ...x,
        dup: !!ex,
        cred: x.valor < 0,
        pessoa: "", // de quem é: o Patrick preenche depois
        cat: (rg && rg.cat) || (h && h.cat) || "",
        porRegra: !!rg,
      };
    })
      .sort((a, b) => a.data.localeCompare(b.data) || a.desc.localeCompare(b.desc));
  }


  /* ---------- resumo do topo: emprestado, juros do mês, próximo vencimento, patrimônio ---------- */
  function resumoTopo(S, hoje) {
    hoje = hoje || new Date().toISOString().slice(0, 10);
    const c = calc(S),
      ym = hoje.slice(0, 7),
      [y, m] = ym.split("-").map(Number);
    const jm = jurosMes(S, ym, hoje);
    // AlenPay: juros das parcelas do mês ainda não pagas e próxima parcela
    const A = S.alenpay || {},
      nomeCli = {};
    (A.clientes || []).forEach((x) => (nomeCli[x.id] = x.nome));
    let jAp = 0;
    const prox = [];
    (A.contratos || []).forEach((k) =>
      (k.parcelas || []).forEach((p) => {
        if (p.pago) return;
        if (String(p.venc).slice(0, 7) === ym) jAp += +p.juros || 0;
        if (p.venc >= hoje)
          prox.push({ date: p.venc, quem: nomeCli[k.cli] || "AlenPay", valor: +p.valor || 0, tipo: "AlenPay" });
      }),
    );
    // empréstimos: juros mensais deste mês e do próximo ainda não pagos
    for (const [yy, mm] of [
      [y, m - 1],
      [m === 12 ? y + 1 : y, m % 12],
    ])
      (S.emprestimos || []).forEach((e) => {
        if (e.encerrado) return;
        const ev = dueOn(e, yy, mm, S, hoje);
        if (ev && !ev.pago && ev.date >= hoje)
          prox.push({ date: ev.date, quem: e.quem, valor: ev.valor, tipo: "Juros" });
      });
    prox.sort((a, b) => a.date.localeCompare(b.date) || b.valor - a.valor);
    const p0 = prox[0] || null,
      mesmoDia = p0 ? prox.filter((x) => x.date === p0.date) : [];
    return {
      emprestado: r2(c.empV),
      jurosMes: r2(Math.max(0, jm.previsto - jm.recebido) + jAp),
      jurosRecebidos: r2(jm.recebido),
      proximo: p0 && {
        date: p0.date,
        quem: mesmoDia.map((x) => x.quem).filter((v, i, a) => a.indexOf(v) === i).join(", "),
        valor: r2(mesmoDia.reduce((t, x) => t + x.valor, 0)),
        n: mesmoDia.length,
      },
      patrimonio: r2(c.patrimonio),
    };
  }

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

  /* ---------- AlenPay: sua parte nos contratos conservadores ---------- */
  // Contrato "conservador" (fluxo repor): cada real recebido do cliente primeiro repõe
  // a reposição (ex.: C+A), depois devolve o seu capital e só então vira ganho.
  // Sua parte = capital ainda não recuperado − o que falta repor. Ela conta como Emprestado.
  function alenpayMeu(S) {
    const A = S && S.alenpay;
    if (!A || !Array.isArray(A.contratos)) return { v: 0, nums: [] };
    const r = A.repor,
      R = r && !r.fim ? Math.max(0, (+r.orig || 0) - sum(r.movs || [], (m) => +m.v)) : 0;
    let cap = 0;
    const nums = [];
    A.contratos.forEach((k) => {
      if (k.fluxo !== "repor" || !Array.isArray(k.parcelas) || k.parcelas.every((p) => p.pago)) return;
      const rec =
        sum(k.parcelas.filter((p) => p.pago), (p) => (p.pgV != null ? +p.pgV : +p.valor)) +
        sum(k.amort || [], (a) => +a.v);
      cap += Math.max(0, (+k.fin || +k.valor || 0) - rec);
      nums.push(k.num);
    });
    return { v: r2(Math.max(0, cap - R)), nums };
  }

  /* ---------- painel: posição do dinheiro ---------- */
  function calc(S) {
    const inv = S.investimentos,
      emp = S.emprestimos.filter((e) => !e.encerrado);
    const pat = sum(inv, (x) => +x.patrick),
      jurI = sum(inv, (x) => +x.juros);
    const por = (k, f) => sum(inv.filter((x) => x.tipo === k), f);
    const apMeu = alenpayMeu(S),
      empV = sum(emp, (x) => +x.valor) + apMeu.v,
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
      imovelTot,
      pat,
      jur: jurI,
      cdb,
      imovel,
      outro,
      empV,
      apMeu: apMeu.v,
      apNums: apMeu.nums,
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
   * do cartão (o Máximo inteiro: contas fixas, gasolina e afins já estão dentro dele),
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
      return { v: r2(Math.max(max, temPat ? +pat || 0 : 0)), modo: "previsao", dia };
    }
    if (temPat) return { v: r2(+pat || 0), modo: "exato", dia };
    return null;
  }


  /* ---------- previsão de 12 meses (CDBs, C+A, aportado, juros financiando) ---------- */
  // Movimentos líquidos do extrato da B3 (13/12/2025 a 03/12/2026), antes do app
  // começar a guardar a série diária. [data, CDBs (Santander/Nubank/Inter), C+A (C6)].
  // Valores negativos são resgates. Saem da conta sozinhos depois de 12 meses.
  const B3_MOV = [["2025-12-24",0,-615.96],["2025-12-26",0,500],["2026-02-18",0,-118.06],["2026-02-20",0,2000],["2026-03-04",0,700],["2026-03-20",0,4000],["2026-03-30",0,-3085.98],["2026-04-06",0,700],["2026-04-07",0,4290],["2026-04-16",0,1300],["2026-04-17",0,1500],["2026-04-20",0,2500],["2026-05-05",0,1570],["2026-05-07",0,700],["2026-05-20",0,2500],["2026-05-27",0,2500],["2026-06-01",0,-9269.89],["2026-06-03",0,3800],["2026-06-05",0,2260],["2026-06-19",0,700],["2026-07-01",0,1800],["2026-07-03",0,4260],["2026-07-15",0,-3814.25],["2026-07-17",0,800],["2026-07-20",0,6400],["2026-07-31",0,1660],["2026-08-03",0,140],["2026-08-05",0,1560],["2026-08-06",0,5720],["2026-08-21",0,200],["2026-08-27",0,-40963.55],["2026-08-31",42000,0],["2026-09-03",1100,0],["2026-09-04",1200,0],["2026-09-08",0,1560],["2026-09-09",4900,700],["2026-09-15",0,-1004.3],["2026-09-16",0,-502.42],["2026-09-21",0,1500],["2026-09-22",800,0],["2026-09-28",0,250],["2026-10-01",0,-51.14],["2026-10-05",0,1247.81],["2026-10-07",0,700],["2026-10-20",5000,0],["2026-10-21",2000,0],["2026-10-22",0,100],["2026-10-27",0,600],["2026-10-29",0,400],["2026-10-30",0,400],["2026-11-03",3000,840],["2026-11-05",0,619.39],["2026-11-06",5000,0],["2026-11-09",170,3900],["2026-11-17",-170.52,0],["2026-11-18",0,-101.75],["2026-11-19",2000,-303.33],["2026-11-24",0,-14698.96],["2026-11-25",-15038.8,14601],["2026-11-26",0,600],["2026-11-27",0,200],["2026-11-30",21000,0],["2026-12-03",0,800]];
  // posição na série diária (S.serie) → coluna do extrato B3
  const B3_COL = { 1: 1, 5: 2 };
  const PREV_PADRAO = {
    selic: 0.1375, // Selic meta vigente (Copom 09/12/2026); o app tenta atualizar sozinho
    pctCdb: 1, // CDBs: 100% do CDI
    pctCa: 1.015, // Balanço C+A: 101,5% do CDI
    ir: 0.175, // IR sobre o lucro
  };
  const dMenos = (d, n) => {
    const x = new Date(d + "T12:00:00Z");
    x.setUTCDate(x.getUTCDate() - n);
    return x.toISOString().slice(0, 10);
  };
  // CDI anual a partir da Selic meta: o CDI fica 0,10 p.p. abaixo dela
  const cdiDe = (selic) => Math.max(0, selic - 0.001);
  // quanto entrou (líquido de retiradas) num item nos últimos 12 meses
  function aporte12(S, i, hoje) {
    const ser = (S && S.serie) || {},
      ks = Object.keys(ser)
        .filter((k) => Array.isArray(ser[k]) && typeof ser[k][i] === "number")
        .sort(),
      ini = dMenos(hoje, 365);
    let total = 0,
      desde = ks[0] || hoje;
    if (ks.length) {
      const base = ks.filter((k) => k <= ini).pop() || ks[0],
        fim = ks.filter((k) => k <= hoje).pop() || ks[ks.length - 1];
      total += ser[fim][i] - ser[base][i];
      if (base <= ini) desde = ini;
    }
    // antes da série existir, usa o extrato da B3 (só CDBs e C+A)
    const col = B3_COL[i];
    if (col && (!ks.length || ks[0] > ini)) {
      const ate = ks[0] || hoje;
      B3_MOV.forEach((m) => {
        if (m[0] > ini && m[0] <= ate) total += m[col];
      });
      desde = ini;
    }
    return { total: r2(total), mes: r2(total / 12), desde };
  }
  // saldo hoje + aporte médio no fim de cada mês, rendendo pctCdi do CDI;
  // o IR (ir) sai só do lucro. Sem taxa (aa = 0) é só a soma dos aportes.
  function previsao(saldo, aporteMes, aa, ir, meses = 12) {
    const i = aa > 0 ? Math.pow(1 + aa, 1 / 12) - 1 : 0;
    let bruto = +saldo || 0;
    for (let m = 0; m < meses; m++) bruto = bruto * (1 + i) + (+aporteMes || 0);
    const investido = (+saldo || 0) + (+aporteMes || 0) * meses,
      lucro = Math.max(0, bruto - investido),
      irV = lucro * (ir || 0);
    return {
      bruto: r2(bruto),
      liquido: r2(bruto - irV),
      investido: r2(investido),
      lucro: r2(lucro - irV),
      ir: r2(irV),
    };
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
    alenpayMeu,
    jurosMes,
    inadimplencia,
    carteira,
    fluxo,
    csv,
    SANT_DIA,
    santAlvo,
    B3_MOV,
    PREV_PADRAO,
    cdiDe,
    aporte12,
    previsao,
    valorBR,
    dataFat,
    limpaFat,
    faturaTexto,
    faturaTabela,
    csvLer,
    chaveFat,
    REGRAS_PADRAO,
    regraDe,
    prepararFatura,
    resumoTopo,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = FC;
  else root.FC = FC;
})(typeof window !== "undefined" ? window : globalThis);
