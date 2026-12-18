  /* ---------- resumo do topo (4 cards) ---------- */
  function renderResumo() {
    const el = $("#resumo");
    if (!el) return;
    const R = FC.resumoTopo(S, today()),
      p = R.proximo,
      dd = p ? Math.round((new Date(p.date + "T12:00") - new Date(today() + "T12:00")) / 864e5) : 0;
    el.innerHTML =
      `<div><span>Total emprestado</span><b>${brl(R.emprestado)}</b><small>empréstimos + sua parte no AlenPay</small></div>` +
      `<div><span>Juros a receber no mês</span><b>${brl(R.jurosMes)}</b><small>${R.jurosRecebidos ? brl(R.jurosRecebidos) + " já recebidos" : "empréstimos + parcelas AlenPay"}</small></div>` +
      `<div><span>Próximo vencimento</span><b>${p ? brl(p.valor) : "—"}</b><small>${p ? `${dd === 0 ? "hoje" : dd === 1 ? "amanhã" : fdate(p.date).slice(0, 5) + " · em " + dd + " dias"} · ${esc(p.quem)}` : "nada em aberto"}</small></div>` +
      `<div><span>Patrimônio total</span><b>${brl(R.patrimonio)}</b><small>disponível + investido + emprestado</small></div>`;
  }

  /* ---------- gráficos: patrimônio no tempo + pizza de onde está o dinheiro ---------- */
  // cores categóricas validadas (azul, laranja, água, amarelo, magenta), na ordem fixa
  const GCOR = {
    light: ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac"],
    dark: ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b"],
  };
  const tema = () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");
  let grDias = 365;
  // recolhível (fica lembrado no aparelho)
  function grOpen(o) {
    const b = $("#tgGr"),
      bx = $("#grBox");
    if (!b || !bx) return;
    bx.hidden = !o;
    b.textContent = o ? "Esconder gráficos" : "Mostrar gráficos";
    b.setAttribute("aria-expanded", o);
    try {
      localStorage.setItem("fpsa_gr", o ? "1" : "0");
    } catch {}
    if (o && S) renderGraf(calc());
  }
  if ($("#tgGr")) {
    $("#tgGr").onclick = () => grOpen($("#grBox").hidden);
    let o = true;
    try {
      o = localStorage.getItem("fpsa_gr") !== "0";
    } catch {}
    grOpen(o);
  }
  {
    const g = $("#grPer");
    g &&
      (g.onclick = (e) => {
        const b = e.target.closest("button");
        if (!b) return;
        grDias = +b.dataset.d;
        g.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
        S && renderGraf(calc());
      });
  }
  const milR = (v) =>
    "R$ " +
    (Math.abs(v) >= 1e6
      ? (v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " mi"
      : Math.abs(v) >= 1e3
        ? Math.round(v / 1e3).toLocaleString("pt-BR") + " mil"
        : Math.round(v).toLocaleString("pt-BR"));
  function renderGraf(c) {
    const L = $("#grLinha"),
      P = $("#grPizza");
    if (!L || !P || $("#grBox")?.hidden) return;
    const cor = GCOR[tema()];
    /* linha */
    const ini = grDias ? new Date(Date.now() - grDias * 864e5).toISOString().slice(0, 10) : "";
    const pts = Object.keys(S.serie)
      .sort()
      .filter((k) => k >= ini && Array.isArray(S.serie[k]) && S.serie[k][7] != null)
      .map((k) => [k, +S.serie[k][7]]);
    if (pts.length < 2) {
      L.innerHTML = `<div class="gr-vz">O gráfico aparece conforme os dias passam: o app guarda o patrimônio de cada dia.</div>`;
    } else {
      // desenha no tamanho real (texto sem distorcer no celular)
      const W = Math.max(280, Math.round(L.getBoundingClientRect().width) || 640),
        H = innerWidth <= 760 ? 180 : 220,
        pl = 8,
        pr = 8,
        pt = 14,
        pb = 26;
      const vs = pts.map((x) => x[1]);
      let mn = Math.min(...vs),
        mx = Math.max(...vs);
      const pad = (mx - mn) * 0.12 || mx * 0.02 || 1;
      mn -= pad;
      mx += pad;
      const X = (i) => pl + (i / (pts.length - 1)) * (W - pl - pr),
        Y = (v) => pt + (1 - (v - mn) / (mx - mn)) * (H - pt - pb);
      const d = pts.map((x, i) => (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(x[1]).toFixed(1)).join(""),
        area = d + `L${X(pts.length - 1).toFixed(1)} ${H - pb}L${X(0).toFixed(1)} ${H - pb}Z`;
      const grid = [0.25, 0.5, 0.75]
        .map((f) => {
          const v = mn + (mx - mn) * (1 - f),
            y = pt + f * (H - pt - pb);
          return `<line x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}" class="gr-g"/><text x="${pl}" y="${y - 4}" class="gr-t">${milR(v)}</text>`;
        })
        .join("");
      const lab = [0, Math.floor((pts.length - 1) / 2), pts.length - 1]
        .map(
          (i, j) =>
            `<text x="${X(i)}" y="${H - 6}" text-anchor="${j === 0 ? "start" : j === 2 ? "end" : "middle"}" class="gr-t">${fdate(pts[i][0]).slice(0, 5)}</text>`,
        )
        .join("");
      const df = vs[vs.length - 1] - vs[0];
      L.innerHTML =
        `<figcaption><span>Patrimônio</span><b>${brl(vs[vs.length - 1])}</b><em class="${df >= 0 ? "up" : "down"}">${df >= 0 ? "+" : "−"}${brl(Math.abs(df))} no período</em></figcaption>` +
        `<div class="gr-box"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Patrimônio de ${fdate(pts[0][0])} a ${fdate(pts[pts.length - 1][0])}"><defs><linearGradient id="grA" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${cor[0]}" stop-opacity=".22"/><stop offset="1" stop-color="${cor[0]}" stop-opacity="0"/></linearGradient></defs>${grid}<path d="${area}" fill="url(#grA)"/><path d="${d}" fill="none" stroke="${cor[0]}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/><line class="gr-x" y1="${pt}" y2="${H - pb}" x1="-9" x2="-9"/>${lab}</svg><i class="gr-dot" style="--c:${cor[0]}"></i><div class="gr-tip" hidden></div></div>`;
      const box = L.querySelector(".gr-box"),
        tip = box.querySelector(".gr-tip"),
        dot = box.querySelector(".gr-dot"),
        cx = box.querySelector(".gr-x");
      const mover = (e) => {
        const r = box.getBoundingClientRect(),
          f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
          i = Math.round(f * (pts.length - 1)),
          xx = (X(i) / W) * r.width,
          yy = (Y(pts[i][1]) / H) * r.height;
        cx.setAttribute("x1", X(i));
        cx.setAttribute("x2", X(i));
        dot.style.cssText = `--c:${cor[0]};left:${xx}px;top:${yy}px;opacity:1`;
        tip.hidden = false;
        tip.innerHTML = `<small>${fdate(pts[i][0])}</small><b>${brl(pts[i][1])}</b>`;
        tip.style.left = Math.min(r.width - 120, Math.max(0, xx - 60)) + "px";
      };
      box.onpointermove = mover;
      box.onpointerdown = mover;
      box.onpointerleave = () => {
        tip.hidden = true;
        dot.style.opacity = 0;
        cx.setAttribute("x1", -9);
        cx.setAttribute("x2", -9);
      };
    }
    /* pizza (rosca) */
    const fat = [
      ["CDBs", c.cdb],
      ["Imóveis e obras", c.imovelTot ?? c.imovel],
      ["Emprestado", c.empV],
      ["Disponível", c.banco],
    ]
      .map((x, i) => ({ n: x[0], v: Math.max(0, +x[1] || 0), c: cor[i] }))
      .filter((x) => x.v > 0.005);
    const tot = fat.reduce((t, x) => t + x.v, 0);
    if (!tot) {
      P.innerHTML = `<div class="gr-vz">Sem valores para mostrar.</div>`;
      return;
    }
    const R = 80,
      r0 = 54,
      gap = fat.length > 1 ? 0.012 : 0;
    let a = -Math.PI / 2;
    const arco = (a0, a1) => {
      const p = (ang, rr) => [100 + rr * Math.cos(ang), 100 + rr * Math.sin(ang)],
        big = a1 - a0 > Math.PI ? 1 : 0,
        [x0, y0] = p(a0, R),
        [x1, y1] = p(a1, R),
        [x2, y2] = p(a1, r0),
        [x3, y3] = p(a0, r0);
      return `M${x0} ${y0}A${R} ${R} 0 ${big} 1 ${x1} ${y1}L${x2} ${y2}A${r0} ${r0} 0 ${big} 0 ${x3} ${y3}Z`;
    };
    const fatias = fat
      .map((x, i) => {
        const ang = (x.v / tot) * Math.PI * 2,
          a0 = a + gap,
          a1 = a + Math.max(ang - gap, 0.001);
        a += ang;
        return fat.length === 1
          ? `<circle cx="100" cy="100" r="${(R + r0) / 2}" fill="none" stroke="${x.c}" stroke-width="${R - r0}" data-f="${i}"/>`
          : `<path d="${arco(a0, a1)}" fill="${x.c}" data-f="${i}"/>`;
      })
      .join("");
    P.innerHTML =
      `<div class="gr-pz"><svg viewBox="0 0 200 200" role="img" aria-label="Distribuição do dinheiro">${fatias}</svg><div class="gr-c"><small id="grCn">Total</small><b id="grCv">${milR(tot)}</b></div></div>` +
      `<ul class="gr-leg">${fat
        .map(
          (x, i) =>
            `<li data-f="${i}"><i style="background:${x.c}"></i><span>${x.n}</span><b>${Math.round((x.v / tot) * 100)}%</b><small>${brl(x.v)}</small></li>`,
        )
        .join("")}</ul>`;
    const foco = (i) => {
      P.querySelectorAll("[data-f]").forEach((el) =>
        el.classList.toggle("off", i != null && +el.dataset.f !== i),
      );
      $("#grCn").textContent = i == null ? "Total" : fat[i].n;
      $("#grCv").textContent = i == null ? milR(tot) : Math.round((fat[i].v / tot) * 100) + "%";
    };
    P.querySelectorAll("[data-f]").forEach((el) => {
      el.onpointerenter = () => foco(+el.dataset.f);
      el.onpointerleave = () => foco(null);
      el.onclick = () => foco(+el.dataset.f);
    });
  }
  {
    let rt = 0,
      lw = innerWidth;
    addEventListener("resize", () => {
      if (innerWidth === lw) return;
      lw = innerWidth;
      clearTimeout(rt);
      rt = setTimeout(() => S && renderGraf(calc()), 200);
    });
  }
  new MutationObserver(() => S && renderGraf(calc())).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  function renderInd(c) {
    const el = $("#ind");
    if (!el) return;
    const t = today(),
      k = t.slice(0, 7),
      cart = FC.carteira(S),
      jm = FC.jurosMes(S, k, t),
      ina = FC.inadimplencia(S, t),
      pctf = (v, d = 1) =>
        (v * 100).toLocaleString("pt-BR", {
          minimumFractionDigits: d,
          maximumFractionDigits: d,
        }) + "%",
      ini = kLabel(cfg().jurosDesde).toLowerCase();
    const tiles = [
      [
        "Taxa média da carteira",
        cart.total ? pctf(cart.taxaMedia, 2) + " a.m." : "—",
        cart.total
          ? `${brl(cart.jurosMes)}/mês sobre ${brl(cart.total)}`
          : "sem empréstimos ativos",
        "",
        "Juros contratados por mês divididos pelo capital emprestado com juros mensais.",
      ],
      [
        `Juros de ${MES[+k.slice(5) - 1].toLowerCase()}`,
        jm.n ? brl(jm.recebido) : "—",
        jm.n
          ? `de ${brl(jm.previsto)} previstos · ${jm.nRec}/${jm.n} pagos`
          : `cobrança começa em ${ini}`,
        jm.n ? (jm.pct >= 0.999 ? "ok" : "") : "",
        "Quanto já entrou dos juros previstos para este mês.",
        jm.n ? jm.pct : null,
      ],
      [
        "Juros em atraso",
        ina.n ? brl(ina.valor) : "Nenhum",
        ina.n
          ? `${ina.n} parcela${ina.n > 1 ? "s" : ""} · ${ina.pessoas} pessoa${ina.pessoas > 1 ? "s" : ""} · ${ina.diasMedio} dias em média`
          : "tudo em dia",
        ina.n ? "late" : "ok",
        "Juros vencidos e não pagos desde o mês configurado em Configurações.",
      ],
      [
        "Maior devedor",
        cart.total ? pctf(cart.concentracao, 0) : "—",
        cart.total
          ? `${esc(cart.maior)} · ${brl(cart.maiorValor)} de ${cart.pessoas} pessoa${cart.pessoas > 1 ? "s" : ""}`
          : "sem empréstimos ativos",
        cart.concentracao > 0.4 ? "warn" : "",
        "Quanto do total emprestado está com uma pessoa só. Acima de 40% o risco fica concentrado.",
      ],
    ];
    el.innerHTML = tiles
      .map(
        ([l, v, sub, st, tip, pr]) =>
          `<div class="it ${st}"><span>${l}<i class="inf" tabindex="0" role="note" aria-label="${esc(tip)}" data-tip="${esc(tip)}">i</i></span><b>${v}</b><small>${sub}</small>${
            pr != null
              ? `<div class="meter" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pr * 100)}" aria-label="Juros recebidos do previsto"><div style="transform:scaleX(${Math.min(1, pr).toFixed(3)})"></div></div>`
              : ""
          }</div>`,
      )
      .join("");
  }
