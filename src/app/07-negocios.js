  /* ---------- juros por cliente (ranking + nomes unificados) ---------- */
  const ALIAS_J = {
    cris: "Dona Cris",
    "dona cris": "Dona Cris",
    "amiga cris": "Amiga da Cris",
    mada: "Dona Mada",
    gilson: "Gilson (Vizinho)",
    "gilson vizinho": "Gilson (Vizinho)",
    "gilson/eloisa": "Gilson (Vizinho)",
    "jeff cleber": "Jeff (Cleber)",
    "jose (cleber)": "José (Cleber)",
    "salim/anaclaudia": "Salim (Ana Claudia)",
    "joao oliveira (kleber)": "João Oliveira (Cleber)",
    "extra de agosto": "Avulso (sem nome)",
  };
  const SUG_J = [
    ["Seu Zé (Cleber)", "José (Cleber)"],
    ["João (Cleber)", "João Oliveira (Cleber)"],
    ["João", "João (Cleber)"],
    ["Lucas", "Lucas (Cleber)"],
    ["Salim (Ana Claudia)", "Salim"],
    ["Heloisa (Vizinha)", "Gilson (Vizinho)"],
  ];
  const kNome = (s) =>
    String(s || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();
  function limpaNome(s) {
    s = String(s || "").trim();
    const m = s.match(/^sobre\s+juros\s*\(?\s*(.+?)\s*\)?$/i);
    if (m) s = m[1];
    s = s
      .replace(/\s*\(?\s*(sobre\s+juros|juros\s+extra)\s*\)?$/i, "")
      .replace(/\s+\d+\/\d+$/, "")
      .trim();
    return s || "Sem nome";
  }
  function nomeJ(raw) {
    const o = S.aliasJuros || {};
    let n = o[kNome(raw)] || limpaNome(raw);
    n = ALIAS_J[kNome(n)] || n;
    for (
      let i = 0;
      i < 4 && o[kNome(n)] && kNome(o[kNome(n)]) !== kNome(n);
      i++
    )
      n = o[kNome(n)];
    return n;
  }
  let rkCache = null,
    rkVer = null,
    rkVerT = 0;
  function rkData() {
    if (rkVer === S && rkVerT === S.atualizado && rkCache) return rkCache;
    const rows = [],
      lim = today().slice(0, 7);
    S.recebimentos.forEach((x) =>
      rows.push({ raw: x.quem || "", k: x.key, v: +x.valor || 0 }),
    );
    S.lanc.forEach((l) => {
      if (l.cat !== "Juros de empréstimo" || l.tipo !== "r") return;
      if (l.h)
        rows.push({ raw: l.desc, k: l.data.slice(0, 7), v: +l.valor || 0 });
      else
        Object.entries(l.pagos || {}).forEach(([k, v]) =>
          rows.push({ raw: l.desc, k, v: +v || 0 }),
        );
    });
    const R = rows.filter((r) => r.k && r.k <= lim),
      cnt = {};
    R.forEach((r) => {
      r.c = nomeJ(r.raw);
      const kk = kNome(r.c);
      (cnt[kk] = cnt[kk] || {})[r.c] = (cnt[kk][r.c] || 0) + 1;
    });
    const disp = {};
    Object.entries(cnt).forEach(
      ([kk, o]) =>
        (disp[kk] = Object.entries(o).sort((a, b) => b[1] - a[1])[0][0]),
    );
    const vars = {};
    R.forEach((r) => {
      r.n = disp[kNome(r.c)];
      (vars[r.n] = vars[r.n] || new Set()).add(r.raw.trim());
    });
    const meses = [...new Set(R.map((r) => r.k))].sort(),
      anos = [...new Set(meses.map((k) => k.slice(0, 4)))];
    rkVer = S;
    rkVerT = S.atualizado;
    return (rkCache = {
      R,
      vars,
      meses,
      anos,
      nomes: Object.keys(vars).sort((a, b) => a.localeCompare(b, "pt-BR")),
    });
  }
  /* juros pagos e lucro de um empréstimo desde a data de saída.
   Juros com id do empréstimo (recebimentos) contam direto. Juros do histórico só têm o nome da pessoa:
   cada pagamento é dividido entre os empréstimos dela que já tinham saído naquela data, proporcional ao valor.
   Lucro = todos os juros recebidos desde a saída; % = lucro sobre o valor emprestado. */
  function empResumo(E) {
    const kn = kNome(nomeJ(E.quem)),
      irm = S.emprestimos.filter((e) => kNome(nomeJ(e.quem)) === kn),
      lim = today();
    const vivo = (e, d) =>
      (e.data || "") <= d && !(e.encerrado && e.em && e.em < d);
    let j = 0,
      n = 0;
    S.recebimentos.forEach((r) => {
      if (r.id === E.id) {
        j += +r.valor || 0;
        n++;
      }
    });
    const rows = [];
    S.lanc.forEach((l) => {
      if (
        l.cat !== "Juros de empréstimo" ||
        l.tipo !== "r" ||
        kNome(nomeJ(l.desc)) !== kn
      )
        return;
      if (l.h) rows.push([l.data, +l.valor || 0]);
      else
        Object.entries(l.pagos || {}).forEach(([k, v]) =>
          rows.push([
            k + "-" + pad(Math.min(+l.dia || +l.data.slice(8, 10) || 1, 28)),
            +v || 0,
          ]),
        );
    });
    rows.forEach(([d, v]) => {
      if (!d || d > lim || !vivo(E, d)) return;
      const tot =
        irm
          .filter((e) => vivo(e, d))
          .reduce((a, e) => a + (+e.valor || 0), 0) || 1;
      j += (v * (+E.valor || 0)) / tot;
      n++;
    });
    j = Math.round(j * 100) / 100;
    const dev = E.encerrado ? Math.min(+E.recebido || 0, +E.valor || 0) : 0,
      luc = j,
      pct = E.valor ? (j / E.valor) * 100 : 0,
      falta = 0;
    return {
      j,
      n,
      luc,
      pct,
      falta,
      dev,
      div: irm.filter((e) => e !== E && !e.encerrado).length,
    };
  }
  const fpct = (v) =>
    (Math.round(v * 10) / 10).toLocaleString("pt-BR", {
      maximumFractionDigits: 1,
    }) + "%";
  function empTopo(E) {
    if (!E) return "";
    const r = empResumo(E),
      pc = Math.min(100, r.pct);
    return (
      `<div class="st5" style="grid-template-columns:1fr 1fr;margin:4px 0 12px"><div><span>Juros já pagos</span><b class="pos">${brl(r.j)}</b><small>desde ${fdate(E.data)}${r.n ? " · " + r.n + " pagamento" + (r.n === 1 ? "" : "s") : ""}</small></div>` +
      `<div style="border-color:${r.luc > 0.005 ? "var(--pos)" : "var(--line)"}"><span>Lucro da operação</span><b class="${r.luc > 0.005 ? "pos" : ""}">${brl(r.luc)}</b><small>${fpct(r.pct)} sobre ${brl(E.valor)} emprestado</small></div></div>` +
      `<div style="height:6px;border-radius:99px;background:var(--line);overflow:hidden;margin:-4px 0 6px"><div style="height:100%;width:${pc.toFixed(1)}%;background:var(--pos)"></div></div>` +
      `<p class="note" style="max-width:none;margin:0 0 10px">${brl(E.valor)} emprestado · ${fpct(r.pct)} de lucro até agora (juros recebidos ÷ valor que saiu).${r.div ? " " + esc(E.quem) + " tem outros empréstimos: os juros antigos foram divididos entre eles pelo valor." : ""}</p>`
    );
  }
  // resumo para um nome (lançamento de juros): 1 empréstimo = quadro completo; vários = soma + linha por empréstimo
  function pesTopo(nome) {
    const kn = kNome(nomeJ(nome)),
      es = ativos()
        .filter((e) => kNome(nomeJ(e.quem)) === kn)
        .sort((a, b) => (a.data || "").localeCompare(b.data || ""));
    if (!es.length) return "";
    if (es.length === 1) return empTopo(es[0]);
    const rs = es.map((e) => [e, empResumo(e)]),
      J = rs.reduce((a, x) => a + x[1].j, 0),
      Lc = J,
      V = es.reduce((a, e) => a + (+e.valor || 0), 0);
    return (
      `<div class="st5" style="grid-template-columns:1fr 1fr;margin:4px 0 8px"><div><span>Juros já pagos</span><b class="pos">${brl(J)}</b><small>${es.length} empréstimos · ${brl(V)}</small></div><div style="border-color:${Lc > 0.005 ? "var(--pos)" : "var(--line)"}"><span>Lucro das operações</span><b class="${Lc > 0.005 ? "pos" : ""}">${brl(Lc)}</b><small>${fpct(V ? (Lc / V) * 100 : 0)} sobre ${brl(V)} emprestado</small></div></div>` +
      rs
        .map(
          ([e, r]) =>
            `<div class="lr" style="grid-template-columns:minmax(0,1fr) auto;font-size:13px;padding:5px 0"><span>${brl(e.valor)} <small style="display:inline">· saiu ${fdate(e.data)}</small></span><span style="text-align:right">juros ${brl(r.j)} · <b class="${r.luc > 0.005 ? "pos" : ""}">lucro ${fpct(r.pct)}</b></span></div>`,
        )
        .join("") +
      `<p class="note" style="max-width:none;margin:6px 0 10px">Lucro = juros recebidos desde a saída; % sobre o valor que saiu. Os juros antigos foram divididos entre os empréstimos de ${esc(es[0].quem)} pelo valor.</p>`
    );
  }
  const somaPor = (R, f) => {
    const o = {};
    R.forEach((r) => {
      if (f(r)) o[r.n] = (o[r.n] || 0) + r.v;
    });
    return Object.entries(o).sort((a, b) => b[1] - a[1]);
  };
  let rkModo = "ano",
    rkAno = "",
    rkMes = "",
    rkSel = "",
    rkTudo = false;
  const pctf = (v, t) =>
    t
      ? ((v / t) * 100).toLocaleString("pt-BR", {
          maximumFractionDigits: v / t < 0.1 ? 1 : 0,
        }) + "%"
      : "—";
  function renderRk() {
    const D = rkData(),
      hoje = today().slice(0, 7),
      anoH = hoje.slice(0, 4);
    const lm = somaPor(D.R, (r) => r.k === hoje)[0],
      la = somaPor(D.R, (r) => r.k.startsWith(anoH))[0];
    $("#rkSub").textContent = D.R.length
      ? `Líder de ${MES[+hoje.slice(5) - 1].toLowerCase()}: ${lm ? lm[0] + " (" + brl(lm[1]) + ")" : "ninguém ainda"} · líder de ${anoH}: ${la ? la[0] + " (" + brl(la[1]) + ")" : "—"}`
      : "Quem mais rendeu juros";
    if ($("#rkBox").hidden) return;
    if (!rkAno || !D.anos.includes(rkAno))
      rkAno = D.anos.includes(anoH) ? anoH : D.anos[D.anos.length - 1] || anoH;
    if (!rkMes)
      rkMes = D.meses.includes(hoje)
        ? hoje
        : D.meses[D.meses.length - 1] || hoje;
    $("#rkAnos").style.display = rkModo === "ano" ? "" : "none";
    $("#rkMesNav").style.display = rkModo === "mes" ? "" : "none";
    $("#rkAnos").innerHTML = D.anos
      .map(
        (a) =>
          `<button data-rka="${a}" class="${a === rkAno ? "on" : ""}">${a}</button>`,
      )
      .join("");
    $("#rkMesT").textContent = kLabel(rkMes);
    [...$("#segRk").children].forEach((b) =>
      b.classList.toggle("on", b.dataset.m === rkModo),
    );
    const inP =
      rkModo === "mes"
        ? (r) => r.k === rkMes
        : rkModo === "ano"
          ? (r) => r.k.startsWith(rkAno)
          : () => true;
    const per =
      rkModo === "mes"
        ? kLabel(rkMes)
        : rkModo === "ano"
          ? rkAno
          : "2024 até hoje";
    const rank = somaPor(D.R, inP),
      tot = rank.reduce((a, x) => a + x[1], 0),
      nPg = D.R.filter(inP).length;
    // comparação com período anterior para o líder
    const prevF =
      rkModo === "mes"
        ? (() => {
            const [y, m] = rkMes.split("-").map(Number),
              p = m === 1 ? y - 1 + "-12" : y + "-" + pad(m - 1);
            return (r) => r.k === p;
          })()
        : rkModo === "ano"
          ? (r) => r.k.startsWith(String(+rkAno - 1))
          : null;
    const prevTot = prevF ? D.R.filter(prevF).reduce((a, r) => a + r.v, 0) : 0;
    const top3 = rank.slice(0, 3).reduce((a, x) => a + x[1], 0);
    const delta = prevF && prevTot ? (tot - prevTot) / prevTot : null;
    $("#rkKpi").innerHTML =
      `<div><span>Maior pagador</span><b>${rank[0] ? esc(rank[0][0]) : "—"}</b><small>${rank[0] ? brl(rank[0][1]) + " · " + pctf(rank[0][1], tot) + " do total" : "sem juros no período"}</small></div>` +
      `<div><span>Total de juros</span><b class="pos">${brl(tot)}</b><small>${nPg} pagamento${nPg === 1 ? "" : "s"}${delta !== null ? ` · ${delta >= 0 ? "▲" : "▼"} ${pctf(Math.abs(delta) * prevTot, prevTot)} vs ${rkModo === "mes" ? "mês" : "ano"} anterior` : ""}</small></div>` +
      `<div><span>2º lugar</span><b>${rank[1] ? esc(rank[1][0]) : "—"}</b><small>${rank[1] ? brl(rank[1][1]) + " · " + pctf(rank[1][1], tot) : ""}</small></div>` +
      `<div><span>Clientes que pagaram</span><b>${rank.length}</b><small>${rank.length > 3 ? "top 3 = " + pctf(top3, tot) + " do total" : ""}</small></div>`;
    // ranking
    const N = rkTudo ? rank.length : Math.min(10, rank.length),
      mx = rank[0] ? rank[0][1] : 1,
      resto = rank.slice(N),
      rv = resto.reduce((a, x) => a + x[1], 0);
    $("#rkRankSub").textContent = rank.length
      ? `${rank.length} clientes · toque num nome para ver o histórico`
      : "";
    $("#rkBars").innerHTML =
      rank
        .slice(0, N)
        .map(
          ([n, v], i) =>
            `<button class="rkr ${n === rkSel ? "sel" : ""}" data-rkn="${esc(n)}" aria-label="${esc(n)}: ${esc(brl(v))}"><span class="n">${i + 1}</span><span class="nm">${esc(n)}</span><span class="t"><div style="width:${(v / mx) * 100}%"></div></span><span class="v">${brl(v)}<small>${pctf(v, tot)}</small></span></button>`,
        )
        .join("") +
        (resto.length
          ? `<button class="rkr out" data-rkall="1"><span class="n">+</span><span class="nm">Outros ${resto.length}</span><span class="t"><div style="width:${(rv / mx) * 100}%"></div></span><span class="v">${brl(rv)}<small>ver todos</small></span></button>`
          : rkTudo && rank.length > 10
            ? `<button class="rkr out" data-rkall="0"><span class="n"></span><span class="nm">Mostrar só top 10</span><span></span><span></span></button>`
            : "") || '<p class="empty">Nenhum juro recebido neste período.</p>';
    // colunas empilhadas: meses do ano (ano/mês) ou anos (tudo)
    const yr = rkModo === "mes" ? rkMes.slice(0, 4) : rkAno,
      cols =
        rkModo === "tudo"
          ? D.anos
          : Array.from({ length: 12 }, (_, i) => yr + "-" + pad(i + 1)).filter(
              (k) => k <= hoje,
            );
    const inC = (c) =>
      rkModo === "tudo" ? (r) => r.k.startsWith(c) : (r) => r.k === c;
    const top5 = somaPor(
      D.R,
      rkModo === "tudo" ? () => true : (r) => r.k.startsWith(yr),
    )
      .slice(0, 5)
      .map((x) => x[0]);
    const ser = [
      ...top5.map((n, i) => ({ n, c: `var(--rk${i + 1})` })),
      { n: "Outros", c: "var(--rk0)" },
    ];
    const colD = cols.map((c) => {
      const rr = D.R.filter(inC(c)),
        o = ser.map((s) =>
          s.n === "Outros"
            ? rr.filter((r) => !top5.includes(r.n)).reduce((a, r) => a + r.v, 0)
            : rr.filter((r) => r.n === s.n).reduce((a, r) => a + r.v, 0),
        );
      return {
        c,
        o,
        t: o.reduce((a, b) => a + b, 0),
        lid: somaPor(rr, () => true)[0],
      };
    });
    const cm = Math.max(1, ...colD.map((x) => x.t));
    $("#rkColT").innerHTML =
      (rkModo === "tudo" ? "Ano a ano" : "Mês a mês · " + yr) +
      "<small>toque numa coluna para abrir o período</small>";
    $("#rkCols").innerHTML =
      colD
        .map(
          (x, ci) =>
            `<button class="c ${rkModo === "mes" && x.c === rkMes ? "sel" : ""}" data-rkc="${x.c}" data-rki="${ci}" aria-label="${esc(rkModo === "tudo" ? x.c : kLabel(x.c))}: ${esc(brl(x.t))}"><span>${x.t ? (x.t >= 1000 ? Math.round(x.t / 1000) + "k" : Math.round(x.t)) : ""}</span><div class="stk" style="height:${(x.t / cm) * 80}%">${x.o.map((v, i) => (v > 0 ? `<div style="flex:${v};background:${ser[i].c}"></div>` : "")).join("")}</div><span>${rkModo === "tudo" ? x.c : MES[+x.c.slice(5) - 1].slice(0, 3)}</span></button>`,
        )
        .join("") || '<p class="empty">Sem dados.</p>';
    $("#rkLeg").innerHTML = ser
      .map((s) => `<span><i style="background:${s.c}"></i>${esc(s.n)}</span>`)
      .join("");
    rkColD = { colD, ser, modo: rkModo };
    // detalhe do cliente
    if (rkSel && D.vars[rkSel]) {
      const rr = D.R.filter((r) => r.n === rkSel),
        tt = rr.reduce((a, r) => a + r.v, 0),
        byM = {};
      rr.forEach((r) => (byM[r.k] = (byM[r.k] || 0) + r.v));
      const ms = D.meses.filter((k) => k >= (Object.keys(byM).sort()[0] || "")),
        mm = Math.max(1, ...Object.values(byM)),
        ult = Object.keys(byM).sort().pop(),
        pos = somaPor(D.R, () => true).findIndex((x) => x[0] === rkSel) + 1;
      const vs = [...D.vars[rkSel]].filter((v) => v !== rkSel);
      $("#rkDet").innerHTML =
        `<div class="rkdet"><h4><span>${esc(rkSel)}</span><button data-rkx="1" style="min-height:26px;padding:0 8px;font-size:12px">Fechar</button></h4><p>${pos}º no geral · ${brl(tt)} em ${Object.keys(byM).length} meses · média ${brl(tt / Math.max(1, Object.keys(byM).length))}/mês · último em ${ult ? kLabel(ult) : "—"}</p>${vs.length ? `<p>Também aparece como: ${vs.map(esc).join(", ")}</p>` : ""}<div class="rkcols">${ms.map((k) => `<div class="c" style="cursor:default" title="${esc(kLabel(k))}: ${esc(brl(byM[k] || 0))}"><div class="stk" style="height:${((byM[k] || 0) / mm) * 85}%"><div style="flex:1"></div></div><span>${k.endsWith("-01") || ms.length <= 14 ? MES[+k.slice(5) - 1].slice(0, 1) + (k.endsWith("-01") ? k.slice(2, 4) : "") : ""}</span></div>`).join("")}</div></div>`;
    } else $("#rkDet").innerHTML = "";
    // nomes unificados
    const grupos = D.nomes
        .map((n) => ({ n, v: [...D.vars[n]].filter((x) => x !== n) }))
        .filter((g) => g.v.length),
      ov = S.aliasJuros || {},
      ign = S.aliasIgn || [];
    $("#rkNn").textContent =
      `· ${D.nomes.length} clientes a partir de ${new Set(D.R.map((r) => r.raw.trim())).size} grafias`;
    const sug = SUG_J.filter(
      ([a, b]) =>
        D.vars[a] && D.vars[b] && !ign.includes(kNome(a) + ">" + kNome(b)),
    );
    $("#rkSug").innerHTML = sug
      .map(
        ([a, b]) =>
          `<div class="rksug"><span>Pode ser a mesma pessoa? <b>${esc(a)}</b> e <b>${esc(b)}</b></span><button data-rkj="${esc(a)}" data-rkp="${esc(b)}">Juntar</button><button data-rki2="${esc(kNome(a) + ">" + kNome(b))}">São diferentes</button></div>`,
      )
      .join("");
    $("#rkMap").innerHTML = grupos
      .map(
        (g) =>
          `<div class="rkm"><b>${esc(g.n)}</b>${g.v.map((v) => `<span class="chip">${esc(v)}${ov[kNome(v)] || ov[kNome(limpaNome(v))] ? ` <a href="#" data-rks="${esc(v)}" title="Separar" style="color:inherit">×</a>` : ""}</span>`).join("")}</div>`,
      )
      .join("");
  }
  let rkColD = null;
  function rkOpen(o) {
    $("#rkBox").hidden = !o;
    $("#tgRk").textContent = o ? "Esconder" : "Mostrar";
    $("#tgRk").setAttribute("aria-expanded", o);
    try {
      localStorage.setItem("fpsa_rk", o ? "1" : "0");
    } catch {}
    S && renderRk();
  }
  $("#tgRk").onclick = () => rkOpen($("#rkBox").hidden);
  $("#segRk").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    rkModo = b.dataset.m;
    S && renderRk();
  };
  $("#rkAnos").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    rkAno = b.dataset.rka;
    S && renderRk();
  };
  const rkMv = (d) => {
    const [y, m] = rkMes.split("-").map(Number),
      t = new Date(y, m - 1 + d, 1);
    const k = t.getFullYear() + "-" + pad(t.getMonth() + 1);
    if (k > today().slice(0, 7)) return;
    rkMes = k;
    rkAno = k.slice(0, 4);
    S && renderRk();
  };
  $("#rkPrev").onclick = () => rkMv(-1);
  $("#rkNext").onclick = () => rkMv(1);
  $("#rkCard").addEventListener("click", (e) => {
    if (!S) return;
    let b;
    if ((b = e.target.closest("[data-rkn]"))) {
      rkSel = rkSel === b.dataset.rkn ? "" : b.dataset.rkn;
      renderRk();
      return;
    }
    if ((b = e.target.closest("[data-rkall]"))) {
      rkTudo = b.dataset.rkall === "1";
      renderRk();
      return;
    }
    if ((b = e.target.closest("[data-rkx]"))) {
      rkSel = "";
      renderRk();
      return;
    }
    if ((b = e.target.closest("[data-rkc]"))) {
      const c = b.dataset.rkc;
      if (c.length === 4) {
        rkModo = "ano";
        rkAno = c;
      } else {
        rkModo = "mes";
        rkMes = c;
        rkAno = c.slice(0, 4);
      }
      $("#rkTip").hidden = true;
      renderRk();
      return;
    }
    if ((b = e.target.closest("[data-rkj]"))) {
      const a = b.dataset.rkj,
        p = b.dataset.rkp;
      mutate(`Juros: “${a}” agrupado com “${p}”`, (s) => {
        s.aliasJuros = s.aliasJuros || {};
        s.aliasJuros[kNome(a)] = p;
      });
      return;
    }
    if ((b = e.target.closest("[data-rki2]"))) {
      const k = b.dataset.rki2;
      mutate("Juros: nomes mantidos separados", (s) => {
        s.aliasIgn = s.aliasIgn || [];
        if (!s.aliasIgn.includes(k)) s.aliasIgn.push(k);
      });
      return;
    }
    if ((b = e.target.closest("[data-rks]"))) {
      e.preventDefault();
      const v = b.dataset.rks;
      mutate(`Juros: “${v}” separado`, (s) => {
        const o = s.aliasJuros || {};
        delete o[kNome(v)];
        delete o[kNome(limpaNome(v))];
        delete o[kNome(ALIAS_J[kNome(limpaNome(v))] || "")];
      });
      return;
    }
  });
  $("#rkJuntar").onclick = () => {
    if (!S) return;
    const ns = rkData().nomes;
    form(
      "Juntar dois nomes",
      [
        {
          k: "de",
          label: "Este nome",
          type: "list",
          value: "",
          options: ns,
          req: 1,
        },
        {
          k: "para",
          label: "passa a contar como",
          type: "list",
          value: "",
          options: ns,
          req: 1,
        },
      ],
      (o) => {
        const a = (o.de || "").trim(),
          p = (o.para || "").trim();
        if (!a || !p || kNome(a) === kNome(p)) return;
        mutate(`Juros: “${a}” agrupado com “${p}”`, (s) => {
          s.aliasJuros = s.aliasJuros || {};
          s.aliasJuros[kNome(a)] = p;
        });
      },
      {
        ok: "Juntar",
        info: "Só muda o agrupamento do ranking. Os lançamentos continuam com o nome original.",
      },
    );
  };
  const rkCols = $("#rkCols");
  rkCols.addEventListener("mousemove", (e) => {
    const b = e.target.closest("[data-rki]"),
      T = $("#rkTip");
    if (!b || !rkColD) {
      T.hidden = true;
      return;
    }
    const x = rkColD.colD[+b.dataset.rki];
    if (!x || !x.t) {
      T.hidden = true;
      return;
    }
    T.innerHTML =
      `<b>${esc(x.c.length === 4 ? x.c : kLabel(x.c))} · ${esc(brl(x.t))}</b>` +
      x.o
        .map((v, i) =>
          v > 0
            ? `<div><span><i style="background:${rkColD.ser[i].c}"></i>${esc(rkColD.ser[i].n)}</span><span>${esc(brl(v))}</span></div>`
            : "",
        )
        .join("") +
      (x.lid
        ? `<div style="margin-top:4px;color:var(--mute)"><span>Líder</span><span>${esc(x.lid[0])}</span></div>`
        : "");
    T.hidden = false;
    const w = T.offsetWidth,
      h = T.offsetHeight;
    T.style.left = Math.min(innerWidth - w - 8, e.clientX + 14) + "px";
    T.style.top = Math.max(8, e.clientY - h - 12) + "px";
  });
  rkCols.addEventListener("mouseleave", () => {
    $("#rkTip").hidden = true;
  });
  try {
    rkOpen(localStorage.getItem("fpsa_rk") !== "0"); // aberto por padrão
  } catch {
    rkOpen(false);
  }
  function recOpen(o) {
    $("#recList").hidden = !o;
    $("#tgRec").textContent = o ? "Esconder" : "Mostrar";
    $("#tgRec").setAttribute("aria-expanded", o);
    try {
      localStorage.setItem("fpsa_rec", o ? "1" : "0");
    } catch {}
  }
  $("#tgRec").onclick = () => recOpen($("#recList").hidden);
  try {
    recOpen(localStorage.getItem("fpsa_rec") !== "0"); // aberto por padrão
  } catch {
    recOpen(false);
  }
  function histOpen(o) {
    $("#histBox").hidden = !o;
    $("#tgHist").textContent = o ? "Esconder histórico" : "Mostrar histórico";
    $("#tgHist").setAttribute("aria-expanded", o);
    try {
      localStorage.setItem("fpsa_hist", o ? "1" : "0");
    } catch {}
  }
  $("#tgHist").onclick = () => histOpen($("#histBox").hidden);
  try {
    histOpen(localStorage.getItem("fpsa_hist") === "1");
  } catch {
    histOpen(false);
  }
  function calOpen(o) {
    $("#calx").classList.toggle("closed", !o);
    $("#tgCal").textContent = o ? "Esconder calendário" : "Mostrar calendário";
    $("#tgCal").setAttribute("aria-expanded", o);
    try {
      localStorage.setItem("fpsa_cal", o ? "1" : "0");
    } catch {}
  }
  $("#tgCal").onclick = () => calOpen($("#calx").classList.contains("closed"));
  try {
    calOpen(localStorage.getItem("fpsa_cal") === "1");
  } catch {
    calOpen(false);
  }
  function setView(v) {
    document.body.dataset.v = v;
    $("#vPainel").hidden = v !== "p";
    $("#vNeg").hidden = v !== "n";
    $("#vCart").hidden = v !== "c";
    $("#vAP").hidden = v !== "a";
    [...$("#tabs").children].forEach((x) => {
      if (x.tagName !== "BUTTON") return;
      x.classList.toggle("on", x.dataset.v === v);
      x.setAttribute("aria-selected", x.dataset.v === v);
    });
    try {
      localStorage.setItem("fpsa_view", v);
    } catch {}
  }
  $("#per").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    kpPer = +b.dataset.p;
    try {
      localStorage.setItem("fpsa_per", kpPer);
    } catch {}
    render();
  };
  $("#tabs").onclick = (e) => {
    const b = e.target.closest("button");
    if (b) setView(b.dataset.v);
  };
  try {
    setView(localStorage.getItem("fpsa_view") || "p");
  } catch {
    setView("p");
  }
  $("#bLanc").onclick = () =>
    need() &&
    form(
      "Lançar no aportado",
      [
        {
          k: "v",
          label: "Valor (use negativo para retirar)",
          type: "money",
          req: 1,
        },
        { k: "d", label: "Descrição (opcional)", type: "text" },
      ],
      (o) => {
        if (!o.v) return;
        mutate(
          `Aportado ${o.v > 0 ? "+" : "−"}${brl(Math.abs(o.v))}${o.d ? " · " + o.d : ""}`,
          (s) => (s.aportado += o.v),
        );
      },
      {
        info: 'Faz o mesmo que o botão "Somar no aportado" do Notion: o Disponível sobe junto.',
      },
    );
  const temaBtn = () => {
    const d = document.documentElement.dataset.theme === "dark";
    $("#bTema").innerHTML = d ? IC.sun : IC.moon;
    $("#bTema").title = d ? "Mudar para tema claro" : "Mudar para tema escuro";
  };
  temaBtn();
  $("#bTema").onclick = () => {
    const n =
      document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = n;
    try {
      localStorage.setItem("fpsa_tema", n);
    } catch {}
    temaBtn();
  };
  $("#bConn").onclick = () => conectar();
  // selo de status: quando não está conectado, tocar nele abre o "Conectar"
  $("#st").addEventListener("click", () => {
    if ($("#st").classList.contains("err")) conectar();
  });
  $("#st").addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && $("#st").classList.contains("err")) {
      e.preventDefault();
      conectar();
    }
  });
  $("#bSync").onclick = async () => {
    if (!ONLINE) {
      conectar();
      return;
    }
    const b = $("#bSync");
    if (b.classList.contains("spin")) return;
    b.classList.add("spin");
    try {
      if (timer) {
        clearTimeout(timer);
        timer = null;
        await flush();
      }
      while (saving) await new Promise((r) => setTimeout(r, 200));
      await carregar();
      toast("Dados atualizados da " + ONDE);
    } catch (e) {
      toast("Não consegui atualizar: " + ((e && e.message) || "sem internet"));
    } finally {
      b.classList.remove("spin");
    }
  };
  $("#bUndo").onclick = doUndo;
  document.addEventListener("keydown", (e) => {
    if (
      (e.ctrlKey || e.metaKey) &&
      e.key.toLowerCase() === "z" &&
      !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)
    ) {
      e.preventDefault();
      doUndo();
    }
  });
  $("#tUndo").onclick = () => {
    doUndo();
    $("#toast").classList.remove("on");
  };
  $("#fEmp").oninput = render;
  $("#cPrev").onclick = () => {
    if (--calM < 0) {
      calM = 11;
      calY--;
    }
    S && renderCal();
  };
  $("#cNext").onclick = () => {
    if (++calM > 11) {
      calM = 0;
      calY++;
    }
    S && renderCal();
  };
  $("#cHoje").onclick = () => {
    calY = new Date().getFullYear();
    calM = new Date().getMonth();
    S && renderCal();
  };
  $("#bTaxa").onclick = () =>
    need() &&
    form(
      "Taxa padrão de juros",
      [
        {
          k: "t",
          label: "Percentual padrão para quem não tem taxa própria (%)",
          type: "money",
          value: Math.round(S.taxa * 1000) / 10,
        },
      ],
      (o) =>
        mutate(
          `Taxa de juros alterada para ${o.t}%`,
          (s) => (s.taxa = o.t / 100),
        ),
    );
  const empF = (e) => [
    { k: "quem", label: "Quem", type: "text", value: e.quem, req: 1 },
    {
      k: "valor",
      label: "Valor emprestado",
      type: "money",
      value: e.valor,
      req: 1,
    },
    {
      k: "data",
      label: "Data do empréstimo",
      type: "date",
      value: e.data || today(),
    },
    {
      k: "pct",
      label: "Juros ao mês (%)",
      type: "money",
      value: Math.round(tx(e) * 1000) / 10,
    },
    {
      k: "mensal",
      label: "Cobra juros todo mês",
      type: "check",
      value: e.mensal !== false,
    },
    {
      k: "venc",
      label: "Data de devolução do valor (opcional)",
      type: "date",
      value: e.venc,
    },
    { k: "nota", label: "Anotações", type: "text", value: e.nota },
  ];
  $("#bEmp").onclick = () =>
    need() &&
    form(
      "Novo empréstimo",
      empF({}),
      (o) =>
        o.valor &&
        mutate(`Empréstimo para ${o.quem}: ${brl(o.valor)}`, (s) => {
          const { pct, ...x } = o;
          s.emprestimos.unshift({
            id: uid(),
            ...x,
            taxa: pct / 100,
            juroDesde: nextM(o.data),
            pagos: {},
          });
        }),
      { info: "O valor sai do Disponível." },
    );
  $("#bInv").onclick = () =>
    need() &&
    form("Novo investimento ou débito", invF_({}), (o) =>
      mutate(`Novo item: ${o.nome}`, (s) =>
        s.investimentos.push({ id: uid(), ...fixI(o) }),
      ),
    );
  function invF_(x) {
    return [
      { k: "nome", label: "Nome", type: "text", value: x.nome, req: 1 },
      {
        k: "tipo",
        label: "Tipo",
        type: "select",
        value: x.tipo || "imovel",
        options: Object.entries(TIPOS),
      },
      {
        k: "patrick",
        label: "Dinheiro Patrick",
        type: "money",
        value: x.patrick,
      },
      { k: "juros", label: "Dinheiro Juros", type: "money", value: x.juros },
      {
        k: "parc",
        label: "Parcelas pagas (opcional)",
        type: "text",
        value: x.parc,
      },
      {
        k: "parcTot",
        label: "Total de parcelas (opcional)",
        type: "text",
        value: x.parcTot,
      },
      { k: "nota", label: "Parcela / anotações", type: "text", value: x.nota },
    ];
  }
  const fixI = (o) => ({
    ...o,
    parc: parseInt(o.parc) || 0,
    parcTot: parseInt(o.parcTot) || 0,
  });
  $("#bCA").onclick = () =>
    need() &&
    form(
      "Nova conta",
      [
        { k: "nome", label: "Nome", type: "text", req: 1 },
        { k: "angelica", label: "Angélica", type: "money" },
        { k: "cleber", label: "Cleber", type: "money" },
      ],
      (o) =>
        mutate(`Nova conta C + A: ${o.nome}`, (s) =>
          s.ca.push({ id: uid(), ...o }),
        ),
    );
  $("#segInv").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    invF = b.dataset.f;
    [...$("#segInv").children].forEach((x) =>
      x.classList.toggle("on", x === b),
    );
    render();
  };

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-a]");
    if (!b || !S) return;
    const id = b.dataset.id;
    let a = b.dataset.a;
    const E = S.emprestimos.find((x) => x.id === id),
      I = S.investimentos.find((x) => x.id === id),
      C = S.ca.find((x) => x.id === id);
    if (a === "rec" && E) {
      const tot = E.valor;
      form(
        `Devolução de ${E.quem}`,
        [
          {
            k: "v",
            label: "Valor devolvido",
            type: "money",
            value: tot,
            req: 1,
          },
        ],
        (o) => {
          if (!o.v) return;
          mutate(
            o.v >= E.valor
              ? `Recebido de ${E.quem}: ${brl(o.v)} (quitado)`
              : `Recebido de ${E.quem}: ${brl(o.v)} (parcial)`,
            (s) => {
              const e2 = s.emprestimos.find((x) => x.id === id);
              if (o.v >= e2.valor) {
                if (o.v > e2.valor) {
                  s.conta.saldo += o.v - e2.valor;
                  s.recebimentos.unshift({
                    id,
                    key: today().slice(0, 7),
                    quem: e2.quem,
                    valor: o.v - e2.valor,
                    em: today(),
                  });
                }
                Object.assign(e2, {
                  encerrado: true,
                  jurosAte: today().slice(0, 7),
                  recebido: o.v,
                  em: today(),
                });
              } else e2.valor = Math.round((e2.valor - o.v) * 100) / 100;
            },
          );
        },
        {
          ok: "Confirmar",
          info: `Valor emprestado: ${brl(tot)}. Devolvendo tudo, o empréstimo é quitado e o valor volta ao Disponível do Painel. O que passar do valor conta como juros e entra no caixa de Negócios. Valor menor abate do principal. Os juros mensais são marcados no calendário.`,
        },
      );
    }
    if (a === "pay" || a === "edl") {
      const src = b.dataset.s,
        k = b.dataset.k;
      if (src === "j" && E && a === "edl")
        return form(
          `Juros de ${E.quem} · ${kLabel(k)}`,
          [
            {
              k: "m",
              label: "Excluir",
              type: "radio",
              value: "este",
              options: [
                ["este", "Só " + kLabel(k), "os outros meses continuam"],
                [
                  "prox",
                  `De ${kLabel(k)} em diante`,
                  "encerra os juros desse empréstimo a partir deste mês",
                ],
              ],
            },
          ],
          (o) =>
            mutate(
              o.m === "este"
                ? `Juros de ${E.quem} (${kLabel(k)}) excluído`
                : `Juros de ${E.quem} encerrados a partir de ${kLabel(k)}`,
              (s) => {
                const x = s.emprestimos.find((y) => y.id === id);
                if (o.m === "este") {
                  x.exclJ = x.exclJ || {};
                  x.exclJ[k] = true;
                } else x.jurosAte = prevM(k);
                if (x.pagos && x.pagos[k] != null && !(x.semCx && x.semCx[k]))
                  s.conta.saldo -= x.pagos[k];
                if (x.pagos) delete x.pagos[k];
                s.recebimentos = s.recebimentos.filter(
                  (r) =>
                    !(
                      r.id === id && (o.m === "este" ? r.key === k : r.key >= k)
                    ),
                );
              },
            ),
          {
            ok: "Excluir",
            top: empTopo(E),
            info: "O empréstimo continua no Painel. Para tirar o empréstimo também, exclua na aba Painel › Empréstimos.",
          },
        );
      if (src === "j" && E) {
        const [yy, mm] = k.split("-").map(Number),
          ev = dueOn(E, yy, mm - 1);
        if (!ev) return;
        if (ev.pago)
          form(
            "Desfazer recebimento",
            [],
            () =>
              mutate(`Juros de ${E.quem} (${kLabel(k)}) desmarcado`, (s) => {
                const x = s.emprestimos.find((y) => y.id === id),
                  v = x.pagos[k];
                if (!(x.semCx && x.semCx[k])) s.conta.saldo -= v;
                if (x.semCx) delete x.semCx[k];
                delete x.pagos[k];
                s.recebimentos = s.recebimentos.filter(
                  (r) => !(r.id === id && r.key === k),
                );
              }),
            {
              ok: "Desfazer",
              top: empTopo(E),
              info: `${E.quem} · ${kLabel(k)} · ${brl(ev.valor)} volta a ficar pendente.`,
            },
          );
        else
          form(
            `Juros de ${E.quem} · ${kLabel(k)}`,
            [
              {
                k: "v",
                label: "Valor recebido",
                type: "money",
                value: ev.valor,
                req: 1,
              },
              {
                k: "jaCx",
                label: "Já está no saldo do caixa (não somar de novo)",
                type: "check",
                value: false,
              },
            ],
            (o) => {
              if (!o.v) return;
              mutate(
                `Juros de ${E.quem} (${kLabel(k)}) recebido: ${brl(o.v)}`,
                (s) => {
                  const x = s.emprestimos.find((y) => y.id === id);
                  x.pagos = x.pagos || {};
                  x.pagos[k] = o.v;
                  if (o.jaCx) {
                    x.semCx = x.semCx || {};
                    x.semCx[k] = true;
                  } else s.conta.saldo += o.v;
                  s.recebimentos.unshift({
                    id,
                    key: k,
                    quem: x.quem,
                    valor: o.v,
                    em: today(),
                  });
                  s.recebimentos = s.recebimentos.slice(0, 2000);
                },
              );
            },
            {
              ok: "Recebi",
              top: empTopo(E),
              info: `Vencimento ${fdate(ev.date)}. Entra no caixa de Negócios e no histórico de ${kLabel(k)}.`,
            },
          );
        return;
      }
      if (src === "v" && E) a = "rec";
      const L = S.lanc.find((x) => x.id === id);
      if (!L) return;
      if (a === "edl") return editLanc(L, k);
      const [yy, mm] = k.split("-").map(Number),
        x = lancOcc(L, yy, mm - 1);
      if (!x) return;
      if (x.pago)
        form(
          "Desfazer pagamento",
          [],
          () =>
            mutate(`${L.desc} (${kLabel(k)}) desmarcado`, (s) =>
              applyPay(s, id, k, null),
            ),
          {
            ok: "Desfazer",
            info: `${L.desc} · ${brl(x.valor)} volta a ficar pendente${L.inv ? " e sai do investimento ligado" : ""}.`,
          },
        );
      else
        form(
          `${L.tipo === "d" ? "Pagar" : "Receber"}: ${L.desc}`,
          [
            { k: "v", label: "Valor", type: "money", value: x.valor, req: 1 },
            {
              k: "jaCx",
              label: "Já está no saldo do caixa (não mexer no caixa)",
              type: "check",
              value: false,
            },
            ...(L.tipo === "d"
              ? [
                  {
                    k: "inv",
                    label: "Lançar também num investimento (Painel)",
                    type: "select",
                    value: L.inv || "",
                    options: [
                      ["", "Não lançar"],
                      ...S.investimentos.map((i) => [i.id, i.nome]),
                    ],
                  },
                  {
                    k: "origem",
                    label: "Como entra no investimento",
                    type: "radio",
                    value: L.origem || "juros",
                    options: ORIG,
                  },
                  {
                    k: "lembrar",
                    label: "Usar essa escolha nos próximos meses",
                    type: "check",
                    value: true,
                  },
                ]
              : []),
          ],
          (o) =>
            o.v &&
            mutate(
              `${L.desc} (${kLabel(k)}) ${L.tipo === "d" ? "pago" : "recebido"}: ${brl(o.v)}${o.inv ? " → " + (S.investimentos.find((i) => i.id === o.inv) || {}).nome : ""}`,
              (s) => {
                if (L.tipo === "d" && o.lembrar) {
                  const x2 = s.lanc.find((y) => y.id === id);
                  x2.inv = o.inv || "";
                  x2.origem = o.origem || "";
                }
                applyPay(
                  s,
                  id,
                  k,
                  o.v,
                  o.jaCx,
                  L.tipo === "d"
                    ? { inv: o.inv || "", origem: o.origem }
                    : null,
                );
              },
            ),
          {
            ok: L.tipo === "d" ? "Pago" : "Recebido",
            info: `Vencimento ${fdate(x.date)}${x.tag ? " · " + x.tag : ""}.`,
          },
        );
      return;
    }
    if (a === "edE" && E)
      form(
        "Editar empréstimo",
        empF(E),
        (o) =>
          mutate(`Empréstimo de ${o.quem} editado`, (s) => {
            const x = s.emprestimos.find((y) => y.id === id);
            if (o.data !== x.data) x.juroDesde = nextM(o.data);
            Object.assign(
              x,
              (({ pct, ...z }) => ({ ...z, taxa: pct / 100 }))(o),
            );
          }),
        {
          top: empTopo(E),
          del: () =>
            form(
              `Excluir empréstimo de ${E.quem}`,
              [
                {
                  k: "m",
                  label: "O que aconteceu?",
                  type: "radio",
                  value: "enc",
                  options: [
                    [
                      "enc",
                      "Foi devolvido / encerrado",
                      `Some daqui. Os juros param a partir de ${kLabel(nextM(today()))}; o que já foi lançado até ${kLabel(today().slice(0, 7))} fica no histórico.`,
                    ],
                    [
                      "apagar",
                      "Foi lançado por engano",
                      "Apaga o empréstimo e todos os juros dele.",
                    ],
                  ],
                },
              ],
              (o) =>
                mutate(
                  o.m === "enc"
                    ? `Empréstimo de ${E.quem} encerrado`
                    : `Empréstimo de ${E.quem} apagado`,
                  (s) => {
                    if (o.m === "enc")
                      Object.assign(
                        s.emprestimos.find((x) => x.id === id),
                        {
                          encerrado: true,
                          jurosAte: today().slice(0, 7),
                          recebido: 0,
                          em: today(),
                        },
                      );
                    else
                      s.emprestimos = s.emprestimos.filter((x) => x.id !== id);
                  },
                ),
              { ok: "Excluir" },
            ),
        },
      );
    if (a === "lan" && I) {
      const fl = [
        { k: "v", label: "Valor", type: "money", req: 1 },
        {
          k: "m",
          label: "De onde vem o dinheiro",
          type: "radio",
          options: [
            [
              "banco",
              "Aportar do banco",
              "Soma em Dinheiro Patrick e sai do Disponível",
            ],
            [
              "juros",
              "Pagar com juros",
              "Soma em Dinheiro Juros, não mexe no banco",
            ],
            [
              "avulso",
              "Aporte avulso",
              "Soma em Dinheiro Patrick e no aportado — dinheiro de fora",
            ],
          ],
        },
      ];
      if (I.parcTot)
        fl.push({
          k: "p",
          label: `Conta como parcela (vai para ${(I.parc || 0) + 1}/${I.parcTot})`,
          type: "check",
          value: true,
        });
      form(
        `Lançar em ${I.nome}`,
        fl,
        (o) => {
          if (!o.v) return;
          const lb = {
            banco: "do banco",
            juros: "com juros",
            avulso: "avulso",
          }[o.m];
          mutate(`${I.nome}: ${brl(o.v)} ${lb}`, (s) => {
            const x = s.investimentos.find((y) => y.id === id);
            if (o.m === "juros") x.juros = (+x.juros || 0) + o.v;
            else x.patrick = (+x.patrick || 0) + o.v;
            if (o.m === "avulso") s.aportado += o.v;
            if (o.p && x.parcTot)
              x.parc = Math.min(x.parcTot, (x.parc || 0) + 1);
          });
        },
        { ok: "Lançar" },
      );
    }
    if (a === "edI" && I)
      form(
        "Editar item",
        invF_(I),
        (o) =>
          mutate(`${o.nome} editado`, (s) =>
            Object.assign(
              s.investimentos.find((x) => x.id === id),
              fixI(o),
            ),
          ),
        {
          del: () =>
            mutate(
              `${I.nome} excluído`,
              (s) =>
                (s.investimentos = s.investimentos.filter((x) => x.id !== id)),
            ),
        },
      );
    if ((a === "caA" || a === "caC") && C) {
      const p = a === "caA" ? "angelica" : "cleber",
        n = a === "caA" ? "Angélica" : "Cleber";
      form(
        `Somar para ${n}`,
        [{ k: "v", label: "Valor", type: "money", req: 1 }],
        (o) =>
          o.v &&
          mutate(`${C.nome}: ${n} ${brl(o.v)}`, (s) => {
            const r = s.ca.find((x) => x.id === id);
            r[p] = (+r[p] || 0) + o.v;
          }),
        { ok: "Somar" },
      );
    }
    if (a === "edC" && C)
      form(
        "Editar conta",
        [
          { k: "nome", label: "Nome", type: "text", value: C.nome, req: 1 },
          {
            k: "angelica",
            label: "Angélica",
            type: "money",
            value: C.angelica,
          },
          { k: "cleber", label: "Cleber", type: "money", value: C.cleber },
        ],
        (o) =>
          mutate(`${o.nome} editado`, (s) =>
            Object.assign(
              s.ca.find((x) => x.id === id),
              o,
            ),
          ),
        {
          del: () =>
            mutate(
              `${C.nome} excluída`,
              (s) => (s.ca = s.ca.filter((x) => x.id !== id)),
            ),
        },
      );
  });

