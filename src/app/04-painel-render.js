  /* ---------- previsão de 12 meses nos cartões ---------- */
  // posição do cartão em #kp → posição na série diária e se rende CDI
  // 1 CDBs · 5 Balanço C + A
  const PV = {
    1: { s: 1, cdi: "pctCdb" },
    5: { s: 5, cdi: "pctCa" },
  };
  const brl0 = (v) =>
    (+v || 0).toLocaleString("pt-BR", {
      style: "currency",
      currency: "BRL",
      maximumFractionDigits: 0,
    });
  const pctTxt = (v, d = 2) =>
    (v * 100).toLocaleString("pt-BR", {
      minimumFractionDigits: 0,
      maximumFractionDigits: d,
    }) + "%";
  // Selic vigente: busca no Banco Central (série 432, Selic meta) uma vez por dia
  const SELIC_K = "fpsa_selic";
  const selicCache = () => {
    try {
      return JSON.parse(localStorage.getItem(SELIC_K) || "null");
    } catch {
      return null;
    }
  };
  function selicAtual() {
    const c = selicCache(),
      man = S && S.cfg && S.cfg.prev && +S.cfg.prev.selic;
    if (man) return { v: man, fonte: "definida em Configurações" };
    if (c && c.v > 0) return { v: c.v, fonte: `Banco Central · ${c.d}` };
    return { v: FC.PREV_PADRAO.selic, fonte: "Copom 09/12/2026" };
  }
  let selicBusca = false;
  function selicAtualizar() {
    const c = selicCache();
    if (selicBusca || (c && c.t === today())) return;
    selicBusca = true;
    const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    ctl && setTimeout(() => ctl.abort(), 8000);
    fetch(
      "https://api.bcb.gov.br/dados/serie/bcdata.sgs.432/dados/ultimos/1?formato=json",
      ctl ? { signal: ctl.signal } : {},
    )
      .then((r) => r.json())
      .then((j) => {
        const v = num(j && j[0] && j[0].valor) / 100;
        if (!(v > 0.01 && v < 0.5)) return;
        const novo = v !== (c && c.v);
        try {
          localStorage.setItem(
            SELIC_K,
            JSON.stringify({ v, d: j[0].data, t: today() }),
          );
        } catch {}
        if (novo && S) render();
      })
      .catch(() => {})
      .finally(() => (selicBusca = false));
  }
  // quais previsões estão abertas (cartão e "Progressão por ano"): fica salvo no aparelho
  const PVK = "fpsa_pv_abertos";
  const pvAb = new Set(
    (() => {
      try {
        return JSON.parse(localStorage.getItem(PVK) || "[]");
      } catch {
        return [];
      }
    })(),
  );
  const pvSalva = () => {
    try {
      localStorage.setItem(PVK, JSON.stringify([...pvAb]));
    } catch {}
  };
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-pvt]");
    if (!b) return;
    const k = b.dataset.pvt,
      card = b.closest(".kc"),
      ab = !pvAb.has(k);
    ab ? pvAb.add(k) : pvAb.delete(k);
    pvSalva();
    if (card) {
      // gira o cartão: a previsão fica no verso
      card.classList.remove("pvf");
      void card.offsetWidth;
      card.classList.add("pvf");
      card.classList.toggle("pvo", ab);
      clearTimeout(card._pvT);
      card._pvT = setTimeout(() => card.classList.remove("pvf"), 550);
    }
    b.setAttribute("aria-expanded", ab);
    b.title = (ab ? "Esconder" : "Ver") + " previsão de 12 meses";
  });
  document.addEventListener(
    "toggle",
    (e) => {
      const d = e.target;
      if (!d.classList || !d.classList.contains("pv-a")) return;
      const k = "a" + d.dataset.pva;
      d.open ? pvAb.add(k) : pvAb.delete(k);
      pvSalva();
    },
    true,
  );
  function prevBloco(i, saldo, o) {
    const pc = { ...FC.PREV_PADRAO, ...((S.cfg && S.cfg.prev) || {}) },
      ap = FC.aporte12(S, o.s, today()),
      sel = selicAtual(),
      cdi = FC.cdiDe(sel.v),
      pct = o.cdi ? +pc[o.cdi] || 1 : 0,
      aa = o.cdi ? cdi * pct : 0,
      ir = o.cdi ? pc.ir : 0,
      p12 = FC.previsao(saldo, ap.mes, aa, ir, 12),
      anos = [1, 2, 3, 5, 10].map((n) => [
        n,
        FC.previsao(saldo, ap.mes, aa, ir, n * 12),
      ]);
    const hist =
      ap.desde > dAdd(today(), -360)
        ? ` · histórico desde ${fdate(ap.desde).slice(0, 5)}`
        : "";
    const tipo = o.cdi
      ? `${pctTxt(pct, 1)} do CDI`
      : "sem rendimento";
    const ganho = o.cdi
      ? `<em class="${p12.lucro >= 0 ? "up" : "down"}">+${brl0(p12.lucro)}</em> líquido`
      : `<em class="${ap.mes >= 0 ? "up" : "down"}">${ap.mes >= 0 ? "+" : "−"}${brl0(Math.abs(ap.mes * 12))}</em> em aportes`;
    const tip = o.cdi
      ? `Saldo de hoje + aporte médio todo mês (${brl(ap.mes)}), rendendo ${pctTxt(pct, 1)} do CDI. CDI ${pctTxt(cdi)} a.a. (Selic ${pctTxt(sel.v)} − 0,10 p.p.; ${sel.fonte}). IR de ${pctTxt(ir, 1)} já descontado do lucro (${brl(p12.ir)}), sem IOF. Aporte médio = o que entrou menos o que saiu nos últimos 12 meses ÷ 12${hist}.`
      : `Saldo de hoje + aporte médio todo mês (${brl(ap.mes)}), sem rendimento. Aporte médio = o que entrou menos o que saiu nos últimos 12 meses ÷ 12${hist}.`;
    return `<div class="pv"><div class="pv-h"><p class="pv-l">Em 12 meses<i class="inf" tabindex="0" role="note" aria-label="${esc(tip)}" data-tip="${esc(tip)}">i</i></p><abbr class="pv-t" title="${esc(tipo)}">${o.cdi ? pctTxt(pct, 1) + " CDI" : "sem CDI"}</abbr></div><strong class="pv-v">${brl(p12.liquido)}</strong><p class="pv-s">Aporte médio <strong>${ap.mes < 0 ? "−" : ""}${brl0(Math.abs(ap.mes))}/mês</strong></p><p class="pv-s">${ganho}${hist ? `<abbr class="pv-n" title="O app guarda o histórico deste item desde ${fdate(ap.desde)}: a média (÷ 12) fica mais precisa com o tempo">*</abbr>` : ""}</p><details class="pv-a" data-pva="${i}"${pvAb.has("a" + i) ? " open" : ""}><summary>Progressão por ano</summary><ol>${anos
      .map(
        ([n, r]) =>
          `<li><abbr>${n} ano${n > 1 ? "s" : ""}</abbr><strong>${brl0(r.liquido)}</strong>${o.cdi ? `<em>+${brl0(r.lucro)}</em>` : ""}</li>`,
      )
      .join("")}</ol></details></div>`;
  }
  function render() {
    if (!S) return;
    selicAtualizar();
    const c = calc(),
      pc = Math.round(S.taxa * 100);
    $("#hAport").textContent = brl(c.banco);
    $("#hAport").classList.toggle("neg", c.banco < 0);
    $("#hSub").textContent =
      c.banco < 0
        ? `Negativo: os lançamentos passaram ${brl(-c.banco)} do total aportado.`
        : `Livre para usar · do total de ${brl(S.aportado)} aportado`;
    const kT =
        [c.cdb, c.imovel, c.outro, c.empV, c.banco].reduce(
          (a, v) => a + Math.max(v, 0),
          0,
        ) || 1,
      pcT = (v) => Math.round((Math.max(v, 0) / kT) * 100) + "% do total",
      pcA = Math.round((Math.max(c.banco, 0) / (S.aportado || 1)) * 100);
    const k = [
      [
        "Total aportado",
        S.aportado,
        `${pcA}% livre`,
        "Tudo que entrou: soma de todos os aportes lançados.",
      ],
      ["CDBs", c.cdb, pcT(c.cdb), "Dinheiro Patrick aplicado em CDBs."],
      [
        "Imóveis e obras",
        c.imovel,
        pcT(c.imovel),
        "Só o Dinheiro Patrick investido em imóveis e obras (o que foi pago com juros fica em Juros financiando).",
      ],
      [
        "Emprestado",
        c.empV,
        pcT(c.empV),
        "Valor em aberto de todos os empréstimos ativos" + (c.apMeu > 0 ? ` + ${brl(c.apMeu)} da sua parte nos contratos AlenPay.` : "."),
      ],
      [
        "Juros financiando",
        c.jur,
        c.empJ ? `+${brl(c.empJ).replace(/,\d\d$/, "")}/mês` : "",
        "Investimentos pagos com o rendimento dos empréstimos (Dinheiro Juros). O badge mostra quanto entra de juros por mês.",
      ],
      [
        "Balanço C + A",
        c.ca,
        S.ca.length + (S.ca.length === 1 ? " conta" : " contas"),
        "Controle conjunto de Cleber + Angélica, separado do seu patrimônio.",
      ],
    ];
    // série diária (um ponto por dia) para os minigráficos
    // posição 7 (patrimônio) foi acrescentada depois: dias antigos não têm
    const sv = [
      S.aportado,
      c.cdb,
      c.imovel,
      c.empV,
      c.jur,
      c.ca,
      c.banco,
      c.patrimonio,
    ].map(
        (v) => Math.round(v * 100) / 100,
      ),
      dk = today();
    if (JSON.stringify(S.serie[dk]) !== JSON.stringify(sv)) {
      S.serie[dk] = sv;
      const ks = Object.keys(S.serie).sort();
      if (ks.length > 420)
        ks.slice(0, ks.length - 420).forEach((x) => delete S.serie[x]);
    }
    const BD = [
        "",
        `${Math.round((Math.max(c.cdb, 0) / kT) * 100)}%`,
        `${Math.round((Math.max(c.imovel, 0) / kT) * 100)}%`,
        `${Math.round((Math.max(c.empV, 0) / kT) * 100)}%`,
        "",
        "",
      ],
      BC = ["", "s1", "s2", "s5", "", ""];
    $("#kp").innerHTML = k
      .map(([l, v, bd, tip], i) => {
        const sp = spark(i);
        const ab = PV[i] && pvAb.has(String(i));
        return `<div class="kc ${sp.tr}${PV[i] ? " kpv" : ""}${ab ? " pvo" : ""}"><div class="kh"><span>${l}<i class="inf" tabindex="0" role="note" aria-label="${esc(tip)}" data-tip="${esc(tip)}">i</i>${PV[i] ? `<button type="button" class="pvb" data-pvt="${i}" aria-expanded="${ab}" aria-label="Previsão de 12 meses" title="${ab ? "Esconder" : "Ver"} previsão de 12 meses">🔮</button>` : ""}</span>${BD[i] ? `<em class="bdg c-${BC[i]}" title="${esc(bd)}">${BD[i]}</em>` : ""}</div><b>${brl(v)}</b><div class="kf"><small class="dl ${sp.tr}" title="${esc(sp.tit)}">${sp.txt}</small>${sp.svg}</div>${PV[i] ? prevBloco(i, v, PV[i]) : ""}</div>`;
      })
      .join("");
    heroChart();
    renderPat(c);
    renderResumo();
    renderGraf(c);
    renderInd(c);
    document.querySelectorAll("#per button").forEach((b) => {
      const on = +b.dataset.p === kpPer;
      b.classList.toggle("on", on);
      b.setAttribute("aria-selected", on);
    });
    const parts = [
        ["CDBs", c.cdb, "--s1"],
        ["Imóveis e obras", c.imovel, "--s2"],
        ["Reposição", c.outro, "--s3"],
        ["Emprestado", c.empV, "--s5"],
        ["Disponível", c.banco, "--s6"],
      ],
      tot = parts.reduce((s, p) => s + Math.max(p[1], 0), 0) || 1;
    $("#bar").innerHTML = parts
      .map(
        (p) =>
          `<div title="${p[0]}: ${brl(p[1])}" style="width:${(Math.max(p[1], 0) / tot) * 100}%;background:var(${p[2]})"></div>`,
      )
      .join("");
    $("#leg").innerHTML = parts
      .map(
        (p) =>
          `<span><i style="background:var(${p[2]})"></i>${p[0]} ${brl(p[1])} · ${Math.round((p[1] / tot) * 100)}%</span>`,
      )
      .join("");
    // empréstimos
    const f = $("#fEmp").value.trim().toLowerCase(),
      now = today();
    const list = ativos()
      .filter(
        (e) => !f || (e.quem + " " + (e.nota || "")).toLowerCase().includes(f),
      )
      .sort((a, b) => (b.data || "").localeCompare(a.data || ""));
    $("#empSub").innerHTML =
      `${ativos().length} em aberto · padrão ${pc}% <span class="bdg pos-b" title="Soma dos juros mensais de todos os empréstimos ativos">+ ${brl(c.empJ)}/mês em juros</span>`;
    const cy = new Date().getFullYear(),
      cm = new Date().getMonth();
    $("#tEmp").innerHTML =
      list
        .map((e) => {
          const j = e.mensal === false ? 0 : jur(e),
            ev = dueOn(e, cy, cm),
            dia = +(e.data || "").slice(8, 10) || 1;
          const dd = ev
            ? Math.round(
                (new Date(ev.date + "T12:00") - new Date(now + "T12:00")) /
                  864e5,
              )
            : 0;
          let ch = !ev
            ? `<span class="due" title="Juros começam em ${esc(fdate(desde(e) + "-" + pad(dia)))}">dia ${dia} · desde ${esc(kLabel(desde(e)).slice(0, 3).toLowerCase())}</span>`
            : ev.pago
              ? `<span class="due ok">✓ dia ${dia} · pago</span>`
              : dd < 0
                ? `<span class="due late">! dia ${dia} · atrasado ${-dd}d</span>`
                : dd === 0
                  ? `<span class="due soon">● Vence hoje</span>`
                  : dd <= 3
                    ? `<span class="due soon">dia ${dia} · em ${dd} dia${dd > 1 ? "s" : ""}</span>`
                    : `<span class="due">dia ${dia} · em ${dd} dias</span>`;
          const dv = e.venc
            ? `<span class="chip">devolve ${fdate(e.venc).slice(0, 5)}</span>`
            : "";
          return `<tr><td class="nm"><span class="av" style="--c:${avCor(e.quem)}" aria-hidden="true">${esc(avIni(e.quem))}</span>${esc(e.quem)}${dv}</td><td class="n">${brl(e.valor)}</td><td class="n">${brl(j)}<small style="display:block;color:var(--mute)">${Math.round(tx(e) * 1000) / 10}%</small></td><td>${e.mensal === false ? '<span class="due">sem juros mensal</span>' : ch}</td><td>${fdate(e.data)}</td><td class="note">${esc(e.nota)}</td><td><div class="act"><button class="sm" data-a="rec" data-id="${esc(e.id)}" title="Registrar devolução">${IC.back}<span>Devolver</span></button><button class="sm ic2" data-a="edE" data-id="${esc(e.id)}" title="Editar" aria-label="Editar">${IC.edit}</button></div></td></tr>`;
        })
        .join("") ||
      `<tr><td colspan="7" class="empty">${f ? "Nenhum empréstimo encontrado." : vazio("Nenhum empréstimo em aberto.", "#bEmp", "+ Empréstimo")}</td></tr>`;
    // sua parte nos contratos AlenPay conservadores (o que você já repôs da reposição)
    if (c.apMeu > 0)
      $("#tEmp").innerHTML += `<tr><td class="nm"><span class="av" style="--c:#2457e6" aria-hidden="true">AP</span>AlenPay · sua parte<span class="chip">${esc(c.apNums.join(", "))}</span></td><td class="n">${brl(c.apMeu)}</td><td class="n">—</td><td><span class="due">volta com as parcelas</span></td><td></td><td class="note">O que você já repôs da reposição. Controlado na aba AlenPay.</td><td></td></tr>`;
    $("#fEmpT").innerHTML =
      `<tr><td>Soma</td><td class="n">${brl(c.empV)}</td><td class="n">${brl(c.empJ)}</td><td></td><td></td><td></td><td></td></tr>`;
    const pp = {};
    ativos().forEach((e) => (pp[e.quem] = (pp[e.quem] || 0) + e.valor));
    const ps = Object.entries(pp).sort((a, b) => b[1] - a[1]),
      mx = ps[0]?.[1] || 1;
    $("#pp").innerHTML =
      ps
        .map(
          ([n, v]) =>
            `<div class="r" title="${esc(n)}: ${brl(v)}"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(n)}</span><div class="t"><div style="width:${(v / mx) * 100}%"></div></div><span class="num">${brl(v)}</span></div>`,
        )
        .join("") || '<p class="empty">Sem empréstimos.</p>';
    // investimentos
    const inv = S.investimentos.filter(
      (x) => invF === "all" || x.tipo === invF,
    );
    $("#tInv").innerHTML =
      inv
        .map((x) => {
          const pq = x.parcTot
              ? Math.min(100, ((x.parc || 0) / x.parcTot) * 100)
              : 0,
            pr = x.parcTot
              ? `<div class="parc"><span>Parcela ${x.parc || 0}/${x.parcTot}</span><span>${x.parcTot - (x.parc || 0) > 0 ? "faltam " + (x.parcTot - (x.parc || 0)) : "quitado ✓"}</span></div><div class="prog pbar ${pq >= 100 ? "done" : pq >= 75 ? "perto" : ""}" title="${Math.round(pq)}% pago"><div style="width:${pq}%"></div></div>`
              : "";
          return `<tr><td class="nm">${esc(x.nome)}<span class="chip t-${esc(x.tipo)}">${TIPOS[x.tipo] || "Outro"}</span></td><td class="n">${brl(x.patrick)}</td><td class="n">${brl(x.juros)}</td><td class="n"><b>${brl((+x.patrick || 0) + (+x.juros || 0))}</b></td><td class="note">${pr}${esc(x.nota)}</td><td><div class="act"><button class="sm" data-a="lan" data-id="${esc(x.id)}" title="Lançar valor">+ Lançar</button><button class="sm ic2" data-a="edI" data-id="${esc(x.id)}" title="Editar" aria-label="Editar">${IC.edit}</button></div></td></tr>`;
        })
        .join("") ||
      `<tr><td colspan="6" class="empty">${vazio("Nada nesta categoria ainda.", "#bInv", "+ Item")}</td></tr>`;
    const sp = inv.reduce((s, x) => s + (+x.patrick || 0), 0),
      sj = inv.reduce((s, x) => s + (+x.juros || 0), 0);
    $("#fInv").innerHTML =
      `<tr><td>Soma${invF === "all" ? " total" : ""}</td><td class="n">${brl(sp)}</td><td class="n">${brl(sj)}</td><td class="n">${brl(sp + sj)}</td><td></td><td></td></tr>`;
    // C+A
    $("#tCA").innerHTML =
      S.ca
        .map(
          (r) =>
            `<tr><td class="nm">${esc(r.nome)}</td><td class="n"><b>${brl((+r.angelica || 0) + (+r.cleber || 0))}</b></td><td class="n">${brl(r.angelica)}</td><td class="n">${brl(r.cleber)}</td><td><div class="act"><button class="sm" data-a="caA" data-id="${esc(r.id)}">+ Angélica</button><button class="sm" data-a="caC" data-id="${esc(r.id)}">+ Cleber</button><button class="sm" data-a="edC" data-id="${esc(r.id)}">Editar</button></div></td></tr>`,
        )
        .join("") ||
      `<tr><td colspan="5" class="empty">${vazio("Nenhuma conta conjunta.", "#bCA", "+ Conta")}</td></tr>`;
    $("#hist").innerHTML =
      S.historico
        .slice(0, 40)
        .map(
          (h) =>
            `<div style="display:flex;gap:12px;padding:7px 0;border-bottom:1px solid var(--line);font-size:14px"><span class="note" style="white-space:nowrap;min-width:9.5em">${fdt(h.t)}</span><span>${esc(h.txt)}</span></div>`,
        )
        .join("") ||
      '<p class="empty">Ainda sem movimentações registradas aqui.</p>';
    $("#quit").innerHTML =
      [...S.emprestimos.filter((e) => e.encerrado).reverse(), ...S.quitados]
        .slice(0, 60)
        .map(
          (q) =>
            `<div style="font-size:14px;padding:6px 0;border-bottom:1px solid var(--line)">${esc(q.quem)} · ${brl(q.valor)} emprestado em ${fdate(q.data)} · recebido ${brl(q.recebido)} em ${fdate(q.em)}</div>`,
        )
        .join("") || '<p class="empty">Nenhum ainda.</p>';
    renderCal();
    renderCart();
    renderAlug();
    cfgInfo();
    try {
      window.APrender && window.APrender();
    } catch (e) {
      console.warn("AlenPay", e);
    }
    $("#cloudInfo").textContent =
      (S.atualizado ? `Última alteração: ${fdt(S.atualizado)}. ` : "") +
      "Um backup automático é criado no primeiro salvamento de cada dia" +
      (info.ultimoBackup
        ? ` · último: ${typeof info.ultimoBackup === "number" ? fdt(info.ultimoBackup) : fdate(info.ultimoBackup)}.`
        : ".");
  }

