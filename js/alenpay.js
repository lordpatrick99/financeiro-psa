/* AlenBank · aba AlenPay
   Simulador (empréstimo Price/SAC com amortizações e cartão parcelado até 12x),
   quanto o banco ganha, gráfico contra o CDI, cadastro de clientes,
   contratos em PDF e controle de pagamentos.
   Os dados ficam em S.alenpay (mesmo arquivo do Drive, mesmo Desfazer). */
(() => {
  const $ = (s) => document.querySelector(s);
  const F = () => window.FPSA || null;
  const D = () => (F() && F().S) || null;
  const AP = () => D() && D().alenpay;
  const esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );
  const brl = (v) =>
    (+v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const num = (s) => {
    s = String(s ?? "").replace(/[R$%\s]/g, "");
    if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
    else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, "");
    const n = parseFloat(s);
    return isFinite(n) ? n : 0;
  };
  const pct = (v, d = 2) =>
    ((+v || 0) * 100).toLocaleString("pt-BR", {
      minimumFractionDigits: d,
      maximumFractionDigits: d,
    }) + "%";
  const dec = (v, d = 2) =>
    (+v || 0).toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
  const pad = (n) => String(n).padStart(2, "0");
  const iso = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const today = () => iso(new Date());
  const pd = (s) => {
    const [y, m, d] = String(s || today()).split("-").map(Number);
    return new Date(y, m - 1, d);
  };
  const fdate = (s) => (s ? s.split("-").reverse().join("/") : "—");
  const addD = (s, n) => {
    const d = pd(s);
    d.setDate(d.getDate() + n);
    return iso(d);
  };
  const addM = (s, n) => {
    const d = pd(s),
      dia = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + n);
    const ult = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(dia, ult));
    return iso(d);
  };
  const dias = (a, b) => Math.round((pd(b) - pd(a)) / 864e5);
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const RM = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- referências de mercado ---------- */
  // média InfinitePay, Mercado Pago e Cielo (crédito antecipado, tabelas públicas de 2026), 1x a 12x
  const MKT = [3.24, 5.7, 6.38, 7.59, 8.2, 8.81, 9.82, 10.45, 11.25, 12.04, 13.01, 13.6];
  const PRE = [
    ["Teto consignado INSS", 1.85],
    ["Média consignado CLT", 3.71],
    ["Média pessoal sem garantia", 6.2],
  ];
  const IOF_D = 0.000082,
    IOF_F = 0.0038;

  /* ---------- estado do simulador (fica só neste aparelho) ---------- */
  const SK = "fpsa_ap_sim";
  const PAD = {
    modo: "emp",
    valor: 10000,
    taxa: 3.45,
    n: 12,
    data: "",
    dias: 30,
    sis: "price",
    iof: false,
    nc: 6,
    maq: 0,
    tx: null,
    cdi: null,
    gar: false,
    garD: "",
    garV: 0,
    ex: [],
  };
  let sim = { ...PAD };
  try {
    sim = { ...PAD, ...JSON.parse(localStorage.getItem(SK) || "{}") };
  } catch {}
  if (!Array.isArray(sim.tx) || sim.tx.length !== 12) sim.tx = MKT.slice();
  sim.ex = []; // amortização extra agora é feita dentro do contrato, não no simulador
  sim.data = today(); // a simulação sempre parte de hoje
  const guarda = () => {
    try {
      localStorage.setItem(SK, JSON.stringify(sim));
    } catch {}
  };
  const cdiPad = () => {
    const s = F() && F().selic ? F().selic() : null;
    return Math.max(0, ((s && s.v) || 0.1375) - 0.001);
  };
  const cdiA = () => (sim.cdi != null && sim.cdi !== "" ? +sim.cdi / 100 : cdiPad());

  /* ---------- cálculos ---------- */
  function sched(F0, o, ex) {
    const i = o.i,
      n = o.n,
      first = addD(o.data, o.dias);
    const B0 = F0 * Math.pow(1 + i, (o.dias - 30) / 30);
    let bal = B0,
      pmt = o.sis === "price" ? (i ? (B0 * i) / (1 - Math.pow(1 + i, -n)) : B0 / n) : 0,
      am = B0 / n,
      k = 0,
      iofD = 0;
    const rows = [];
    while (bal > 0.005 && k < 600) {
      k++;
      const rem = n - k,
        venc = addM(first, k - 1),
        d = dias(o.data, venc),
        j = bal * i;
      let a = o.sis === "price" ? pmt - j : am;
      if (a > bal || rem <= 0) a = bal;
      bal -= a;
      iofD += a * IOF_D * Math.min(d, 365);
      let x = 0;
      for (const e of ex)
        if (+e.mes === k && bal > 0.005) {
          const v = Math.min(+e.valor || 0, bal);
          x += v;
          bal -= v;
          if (e.modo === "parcela" && rem > 0) {
            if (o.sis === "price") pmt = i ? (bal * i) / (1 - Math.pow(1 + i, -rem)) : bal / rem;
            else am = bal / rem;
          }
        }
      rows.push({ k, venc, d, p: a + j, j, a, x, bal: Math.max(bal, 0) });
    }
    return { rows, iofD, B0 };
  }
  // taxa mensal que iguala o valor liberado às parcelas (dias corridos / 30)
  function tir(P, fl) {
    const f = (x) => fl.reduce((t, [d, v]) => t + v / Math.pow(1 + x, d / 30), 0) - P;
    let lo = 0,
      hi = 2;
    if (f(0) <= 0) return 0;
    for (let q = 0; q < 120; q++) {
      const m = (lo + hi) / 2;
      f(m) > 0 ? (lo = m) : (hi = m);
    }
    return (lo + hi) / 2;
  }
  function calcEmp(o) {
    const ex = o.ex.filter((e) => +e.valor > 0 && +e.mes >= 1 && +e.mes < o.n);
    const r = sched(1, o, []).iofD + IOF_F;
    const F0 = o.iof ? o.P / (1 - r) : o.P,
      iof = o.iof ? F0 * r : 0;
    const base = sched(F0, o, []),
      com = sched(F0, o, ex);
    const tot = (s) => s.rows.reduce((t, x) => t + x.p + x.x, 0);
    const pagoB = tot(base),
      pago = tot(com);
    const cet = tir(o.P, base.rows.map((x) => [x.d, x.p]));
    return {
      tipo: "emp",
      P: o.P,
      F: F0,
      iof,
      rows: com.rows,
      base: base.rows,
      pago,
      pagoB,
      juros: pago - F0,
      jurosB: pagoB - F0,
      ganho: pago - F0,
      i: o.i,
      cet,
      ex,
    };
  }
  function calcCart(o) {
    const n = o.nc,
      t = (+o.tx[n - 1] || 0) / 100,
      tot = o.P * (1 + t),
      p = tot / n,
      first = addD(o.data, 30),
      fl = [];
    for (let k = 1; k <= n; k++) {
      const venc = addM(first, k - 1);
      fl.push([dias(o.data, venc), p, venc]);
    }
    const ieq = tir(o.P, fl);
    let bal = o.P;
    const rows = fl.map(([d, v, venc], i) => {
      const j = bal * ieq,
        a = i === n - 1 ? bal : v - j;
      bal -= a;
      return { k: i + 1, venc, d, p: v, j, a, x: 0, bal: Math.max(bal, 0) };
    });
    const maq = (tot * (+o.maq || 0)) / 100;
    return {
      tipo: "cart",
      P: o.P,
      F: o.P,
      iof: 0,
      rows,
      base: rows,
      pago: tot,
      pagoB: tot,
      juros: tot - o.P,
      jurosB: tot - o.P,
      maq,
      ganho: tot - o.P - maq,
      t,
      i: ieq,
      cet: ieq,
      ex: [],
    };
  }
  const opts = () => ({
    P: +sim.valor || 0,
    i: (+sim.taxa || 0) / 100,
    n: Math.max(1, Math.min(420, parseInt(sim.n) || 1)),
    data: sim.data || today(),
    dias: Math.max(1, Math.min(180, parseInt(sim.dias) || 30)),
    sis: sim.sis,
    iof: !!sim.iof,
    ex: [],
    nc: Math.max(1, Math.min(12, parseInt(sim.nc) || 1)),
    tx: sim.tx,
    maq: sim.maq,
  });
  const calc = () => (sim.modo === "cart" ? calcCart(opts()) : calcEmp(opts()));

  // patrimônio do banco: empréstimo (saldo a receber + parcelas reinvestidas no CDI) × o mesmo valor no CDI
  function serie(R, cdi = cdiA()) {
    const c = Math.pow(1 + cdi, 1 / 12) - 1,
      H = R.rows.length ? R.rows[R.rows.length - 1].d : 30,
      i = R.i;
    const val = (D0) => {
      let fv = 0,
        ult = 0,
        bal = R.tipo === "cart" ? R.P : R.F;
      for (const r of R.rows) {
        if (r.d > D0) break;
        fv += (r.p + r.x) * Math.pow(1 + c, (D0 - r.d) / 30);
        ult = r.d;
        bal = r.bal;
      }
      const claim = bal > 0.005 ? bal * Math.pow(1 + i, (D0 - ult) / 30) : 0;
      return fv + claim;
    };
    const pts = [];
    for (let d = 0; d < H; d += 30) pts.push(d);
    pts.push(H);
    return {
      H,
      pts: pts.map((d) => ({ d, emp: val(d), cdi: R.F * Math.pow(1 + c, d / 30) })),
      empF: val(H),
      cdiF: R.F * Math.pow(1 + c, H / 30),
    };
  }

  /* ---------- formulário do simulador ---------- */
  const inp = (id) => document.getElementById(id);
  function preenche() {
    inp("apValor").value = dec(sim.valor);
    inp("apTaxa").value = dec(sim.taxa);
    inp("apN").value = sim.n;
    inp("apData").value = sim.data;
    inp("apDataC").value = sim.data;
    inp("apDias").value = sim.dias;
    inp("apIof").checked = !!sim.iof;
    inp("apMaq").value = dec(sim.maq);
    inp("apCdi").value = sim.cdi != null && sim.cdi !== "" ? dec(sim.cdi) : "";
    inp("apCdi").placeholder = dec(cdiPad() * 100) + " (Selic − 0,10)";
    inp("apGar").checked = !!sim.gar;
    inp("apGarD").value = sim.garD || "";
    inp("apGarV").value = sim.garV ? dec(sim.garV) : "";
    drawTx();
  }
  function le() {
    sim.valor = num(inp("apValor").value);
    sim.taxa = num(inp("apTaxa").value);
    sim.n = parseInt(inp("apN").value) || 1;
    sim.dias = parseInt(inp("apDias").value) || 30;
    sim.iof = inp("apIof").checked;
    sim.maq = num(inp("apMaq").value);
    const c = inp("apCdi").value.trim();
    sim.cdi = c === "" ? null : num(c);
    sim.gar = inp("apGar").checked;
    sim.garD = inp("apGarD").value.trim();
    sim.garV = num(inp("apGarV").value);
    const dt = sim.modo === "cart" ? inp("apDataC").value : inp("apData").value;
    if (/^\d{4}-\d{2}-\d{2}$/.test(dt)) sim.data = dt;
  }
  function drawTx() {
    inp("apTx").innerHTML = sim.tx
      .map(
        (t, i) =>
          `<label>${i + 1}x<input inputmode="decimal" data-tx="${i}" value="${dec(t)}" aria-label="Taxa em ${i + 1} vezes (%)"></label>`,
      )
      .join("");
  }
  function drawPre() {
    const t = +sim.taxa;
    inp("apPre").innerHTML = PRE.map(
      ([n, v], k) =>
        `<button type="button" data-p="${k}" class="${Math.abs(t - v) < 0.001 ? "on" : ""}">${n} · ${dec(v)}%</button>`,
    ).join("");
  }
  function drawNx() {
    const P = +sim.valor || 0;
    inp("apNx").innerHTML = sim.tx
      .map((t, i) => {
        const tot = P * (1 + t / 100),
          n = i + 1;
        return `<button type="button" data-n="${n}" class="${n === +sim.nc ? "on" : ""}" aria-pressed="${n === +sim.nc}"><b>${n}x</b><small>${brl(tot / n)}</small><small>taxa ${dec(t)}%</small></button>`;
      })
      .join("");
  }
  function setSeg(box, attr, v) {
    [...box.querySelectorAll("button")].forEach((b) => {
      const on = b.dataset[attr] === v;
      b.classList.toggle("on", on);
      b.setAttribute("aria-selected", on);
    });
  }
  function modo(m, anim) {
    sim.modo = m;
    setSeg(inp("apModo"), "m", m);
    document.querySelectorAll("#vAP .ap-emp").forEach((x) => (x.hidden = m !== "emp"));
    document.querySelectorAll("#vAP .ap-cart").forEach((x) => (x.hidden = m !== "cart"));
    if (anim && !RM()) {
      const g = inp("apSim");
      g.classList.remove("mx-grow");
      void g.offsetWidth;
      g.classList.add("mx-grow");
      setTimeout(() => g.classList.remove("mx-grow"), 900);
    }
  }

  /* ---------- desenho do simulador ---------- */
  let ultimo = null;
  function renderSim() {
    const o = opts();
    setSeg(inp("apSis"), "s", sim.sis);
    inp("apGarD").closest(".ap-gar").hidden = !sim.gar;
    inp("apGdS").textContent = sim.gar ? sim.garD || "ativada" : "opcional";
    drawPre();
    drawNx();
    if (!(o.P > 0)) {
      inp("apRes").innerHTML = `<p class="l">Informe o valor liberado ao cliente.</p>`;
      inp("apKpi").innerHTML = "";
      gSim.draw(null);
      inp("apParcT").innerHTML = "";
      ultimo = null;
      return;
    }
    const R = calc(),
      G = serie(R);
    ultimo = R;
    const n = R.rows.length,
      r0 = R.rows[0],
      emp = R.tipo === "emp";
    const extra = G.empF - G.cdiF,
      rendCdi = G.cdiF - R.F,
      meses = Math.max(1, Math.round(G.H / 30));

    // KPIs: quanto o banco ganha
    const k = [
      [
        "ap-hi",
        "AlenBank ganha nesta operação",
        brl(R.ganho),
        `${pct(R.ganho / R.P, 1)} sobre ${brl(R.P)} em ${meses} ${meses === 1 ? "mês" : "meses"}`,
      ],
      emp
        ? ["", "Taxa do contrato", `${pct(R.i)} a.m.`, `${pct(Math.pow(1 + R.i, 12) - 1, 1)} a.a. · CET ${pct(R.cet)} a.m.`]
        : ["", `Taxa no ${o.nc}x`, pct(R.t), `equivale a ${pct(R.i)} a.m. · ${pct(Math.pow(1 + R.i, 12) - 1, 1)} a.a.`],
      ["", "Recebe de volta", brl(R.pago), `${n} parcela${n > 1 ? "s" : ""}${R.ex.length ? " + amortizações" : ""}`],
      ["", "No CDI 100% renderia", brl(rendCdi), `${pct(cdiA())} a.a. no mesmo prazo`],
      [
        extra >= 0 ? "ap-up" : "ap-dn",
        "Ganho acima do CDI",
        `${extra >= 0 ? "+" : "−"}${brl(Math.abs(extra))}`,
        `${rendCdi > 0 ? dec(G.empF / R.F - 1 > 0 ? (G.empF - R.F) / rendCdi : 0, 1) + "× o rendimento do CDI" : "comparando no fim do prazo"}`,
      ],
    ];
    inp("apKpi").innerHTML = k
      .map(
        ([c, t, b, s]) =>
          `<div class="${c}"><span>${t}</span><b class="${c === "ap-up" ? "pos" : c === "ap-dn" ? "negt" : ""}">${b}</b><small>${s}</small></div>`,
      )
      .join("");

    // resultado
    const ultP = R.rows[n - 1];
    const sac = emp && sim.sis === "sac";
    let eco = "";
    if (emp && R.ex.length) {
      const nb = R.base.length;
      eco = `<div class="eco">Com as amortizações o cliente quita em <b>${n}</b> parcelas em vez de ${nb} e paga <b>${brl(R.jurosB - R.juros)}</b> a menos de juros. A taxa continua ${pct(R.i)} a.m.; o ganho do banco em reais cai na mesma medida.</div>`;
    }
    const gar = sim.gar
      ? `<div class="eco">Garantia: ${esc(sim.garD || "bem em penhor")}${sim.garV ? ` · ${brl(sim.garV)} (${dec((sim.garV / R.P) * 100, 0)}% do valor liberado)` : ""}</div>`
      : "";
    inp("apRes").innerHTML =
      `<div class="l">${sac ? `1ª parcela (de ${n}), depois decrescente` : emp ? `${n}x de` : `${o.nc}x no cartão de`}</div>` +
      `<div class="big">${brl(r0.p)}</div>` +
      `<div class="l">${emp ? `1º vencimento ${fdate(r0.venc)}${sac ? ` · última ${brl(ultP.p)}` : ""}` : `cliente paga ${brl(R.pago)} no total · 1ª em ${fdate(r0.venc)}`}</div>` +
      `<div class="kp2">` +
      `<div><b>${brl(R.pago)}</b><span>Total que o cliente paga</span></div>` +
      `<div><b>${brl(R.juros)}</b><span>${emp ? "Juros" : "Acréscimo da taxa"}</span></div>` +
      (emp
        ? `<div><b>${R.iof ? brl(R.iof) : "Sem IOF"}</b><span>IOF${R.iof ? " embutido" : ""}</span></div><div><b>${pct(R.cet)} a.m.</b><span>CET · ${pct(Math.pow(1 + R.cet, 12) - 1, 1)} a.a.</span></div>`
        : `<div><b>${brl(R.maq)}</b><span>Custo da maquininha</span></div><div><b>${pct(R.i)} a.m.</b><span>Juros equivalentes</span></div>`) +
      `</div>${eco}${gar}`;

    // gráfico
    inp("apLeg").innerHTML = LEG;
    inp("apGrafSub").textContent = `· ${brl(R.F)} emprestado ou aplicado por ${meses} ${meses === 1 ? "mês" : "meses"}`;
    inp("apGrafNota").innerHTML = `No fim: emprestando, o AlenBank chega a <b>${brl(G.empF)}</b>; no CDI chegaria a <b>${brl(G.cdiF)}</b>. A linha do empréstimo soma o saldo que o cliente ainda deve com as parcelas já recebidas reaplicadas no CDI, por isso as duas partem do mesmo ponto e a comparação é justa. Não considera inadimplência.`;
    gSim.draw(G);

    // parcela a parcela
    inp("apParcN").textContent =
      `${n} parcela${n > 1 ? "s" : ""} · ${brl(R.pago)}` +
      (emp && R.ex.length ? ` · ${R.ex.length} amortizaç${R.ex.length > 1 ? "ões" : "ão"}` : "");
    inp("apParcT").innerHTML = tabelaParc(R.rows, false);

    const temCli = AP() && AP().clientes.length;
    inp("apActNote").textContent = temCli
      ? "Escolha o cliente ao fechar. O contrato guarda esta simulação e passa a controlar os pagamentos."
      : "Ao fechar, você cadastra o cliente e o contrato passa a controlar os pagamentos.";
  }
  function tabelaParc(rows, emp) {
    return (
      `<thead><tr><th>Nº</th><th>Vencimento</th><th class="n">Parcela</th><th class="n">Juros</th><th class="n">Amortização</th>${emp ? '<th class="n">Extra</th>' : ""}<th class="n">Saldo</th></tr></thead><tbody>` +
      rows
        .map(
          (r) =>
            `<tr class="${r.x ? "x" : ""}"><td>${r.k}</td><td>${fdate(r.venc)}</td><td class="n">${brl(r.p)}</td><td class="n">${brl(r.j)}</td><td class="n">${brl(r.a)}</td>${emp ? `<td class="n">${r.x ? brl(r.x) : ""}</td>` : ""}<td class="n">${brl(r.bal)}</td></tr>`,
        )
        .join("") +
      `</tbody><tfoot><tr><td colspan="2">Total</td><td class="n">${brl(rows.reduce((t, r) => t + r.p, 0))}</td><td class="n">${brl(rows.reduce((t, r) => t + r.j, 0))}</td><td class="n">${brl(rows.reduce((t, r) => t + r.a, 0))}</td>${emp ? `<td class="n">${brl(rows.reduce((t, r) => t + r.x, 0))}</td>` : ""}<td></td></tr></tfoot>`
    );
  }

  /* ---------- gráfico SVG (um para a simulação, outro para o contrato) ---------- */
  function mkGraf(svgId, tipId, alt = 280) {
    let ult = null,
      kd = 1;
    const kfmt = (v) =>
      v >= 1e6
        ? "R$ " + dec(v / 1e6, kd) + " mi"
        : v >= 1e3
          ? "R$ " + dec(v / 1e3, kd) + " mil"
          : "R$ " + dec(v, 0);
    const svg = inp(svgId),
      t = inp(tipId);
    function draw(G) {
      ult = G;
      const W = svg.clientWidth || 600,
        H = alt,
        L = 64,
        Rr = 12,
        T = 12,
        B = 28;
      if (!G || !G.pts.length) {
        svg.innerHTML = "";
        return;
      }
      const vs = G.pts.flatMap((p) => [p.emp, p.cdi]),
        mn0 = Math.min(...vs),
        mx0 = Math.max(...vs),
        padv = (mx0 - mn0) * 0.08 || mx0 * 0.05 || 1,
        mn = mn0 - padv,
        mx = mx0 + padv;
      const x = (d) => L + (d / (G.H || 1)) * (W - L - Rr),
        y = (v) => T + (1 - (v - mn) / (mx - mn)) * (H - T - B);
      const path = (k) => G.pts.map((p, i) => (i ? "L" : "M") + x(p.d).toFixed(1) + " " + y(p[k]).toFixed(1)).join("");
      const ticks = H < 200 ? 2 : 4,
        yt = [...Array(ticks + 1)].map((_, i) => mn + ((mx - mn) * i) / ticks),
        un = mx >= 1e6 ? 1e6 : 1e3,
        passoY = (mx - mn) / ticks / un;
      kd = passoY >= 1 ? 0 : passoY >= 0.1 ? 1 : 2;
      const meses = Math.round(G.H / 30),
        passo = Math.max(1, Math.ceil(meses / Math.max(2, Math.floor((W - L) / 70)))),
        xt = [];
      for (let m = 0; m <= meses; m += passo) xt.push(m);
      const hj = G.hoje != null && G.hoje > 0 && G.hoje < G.H ? x(G.hoje) : null;
      svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
      svg.innerHTML =
        yt
          .map(
            (v) =>
              `<line class="gx" x1="${L}" x2="${W - Rr}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${kfmt(v)}</text>`,
          )
          .join("") +
        xt.map((m) => `<text x="${x(m * 30)}" y="${H - 8}" text-anchor="middle">${m === 0 ? G.zero || "hoje" : m + "m"}</text>`).join("") +
        (hj != null ? `<line class="gx hj" x1="${hj}" x2="${hj}" y1="${T}" y2="${H - B}"/><text x="${hj + 4}" y="${T + 10}" class="hjt">hoje</text>` : "") +
        `<path class="a-emp" d="${path("emp")}L${x(G.H)} ${H - B}L${x(0)} ${H - B}Z"/>` +
        `<path class="l-cdi" d="${path("cdi")}"/><path class="l-emp" d="${path("emp")}"/>` +
        `<circle cx="${x(G.H)}" cy="${y(G.empF)}" r="4" fill="var(--acc)"/><circle cx="${x(G.H)}" cy="${y(G.cdiF)}" r="4" fill="var(--s2)"/>` +
        `<line class="cur" y1="${T}" y2="${H - B}" x1="-10" x2="-10"/>`;
      svg._x = x;
      svg._L = L;
      svg._R = W - Rr;
    }
    function fora() {
      t.hidden = true;
      const c = svg.querySelector(".cur");
      c && c.classList.remove("on");
    }
    function tip(e) {
      if (!ult || !svg._x) return;
      const r = svg.getBoundingClientRect(),
        px = e.clientX - r.left;
      if (px < svg._L - 10 || px > svg._R + 10) return fora();
      let best = ult.pts[0];
      for (const p of ult.pts) if (Math.abs(svg._x(p.d) - px) < Math.abs(svg._x(best.d) - px)) best = p;
      const cx = svg._x(best.d),
        cur = svg.querySelector(".cur");
      cur.setAttribute("x1", cx);
      cur.setAttribute("x2", cx);
      cur.classList.add("on");
      const m = Math.round(best.d / 30),
        dif = best.emp - best.cdi;
      t.innerHTML = `<b>${m === 0 ? (ult.zero ? "Início" : "Hoje") : "Mês " + m}</b>Empréstimo ${brl(best.emp)}<br>CDI ${brl(best.cdi)}<br><span class="${dif >= 0 ? "pos" : "negt"}">${dif >= 0 ? "+" : "−"}${brl(Math.abs(dif))}</span>`;
      t.hidden = false;
      const tw = t.offsetWidth;
      t.style.left = Math.max(0, Math.min(r.width - tw, cx + 12 + tw > r.width ? cx - tw - 12 : cx + 12)) + "px";
    }
    svg.addEventListener("pointermove", tip);
    svg.addEventListener("pointerdown", tip);
    svg.addEventListener("pointerleave", fora);
    new ResizeObserver(() => ult && draw(ult)).observe(svg);
    return { draw, redraw: () => ult && draw(ult) };
  }
  const gSim = mkGraf("apSvg", "apTip", 220),
    gCt = mkGraf("apCSvg", "apCTip", 150);
  const LEG = `<span><i style="background:var(--acc)"></i>Empréstimo</span><span><i style="background:var(--s2)"></i>CDI 100%</span>`;

  /* ---------- clientes ---------- */
  const CORES = ["#2457e6", "#0a7a3d", "#c2410c", "#7c4ddb", "#0e7490", "#b91c1c", "#a16207", "#be185d"];
  const corN = (n) => {
    let h = 0;
    for (const c of String(n)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return CORES[h % CORES.length];
  };
  const ini = (n) =>
    String(n || "?")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0].toUpperCase())
      .join("") || "?";
  const cliDe = (id) => (AP() ? AP().clientes.find((c) => c.id === id) : null);
  function cliForm(c, depois) {
    const f = F();
    if (!f || !f.need()) return;
    const novo = !c;
    c = c || {};
    const usados = novo ? 0 : AP().contratos.filter((k) => k.cli === c.id).length;
    f.form(
      novo ? "Novo cliente" : "Editar cliente",
      [
        { k: "nome", label: "Nome completo", type: "text", value: c.nome, req: 1 },
        { k: "cpf", label: "CPF", type: "text", value: c.cpf },
        { k: "tel", label: "Telefone / WhatsApp", type: "text", value: c.tel },
        { k: "email", label: "E-mail", type: "text", value: c.email },
        { k: "end", label: "Endereço", type: "text", value: c.end },
        { k: "renda", label: "Renda mensal (R$)", type: "money", value: c.renda || "" },
        { k: "obs", label: "Observações", type: "text", value: c.obs },
      ],
      (o) => {
        if (!o.nome) return;
        const id = c.id || uid();
        f.mutate(novo ? `Cliente ${o.nome} cadastrado` : `Cliente ${o.nome} atualizado`, (S) => {
          const A = S.alenpay;
          const x = A.clientes.find((z) => z.id === id);
          const dados = { nome: o.nome, cpf: o.cpf, tel: o.tel, email: o.email, end: o.end, renda: o.renda || 0, obs: o.obs };
          if (x) Object.assign(x, dados);
          else A.clientes.push({ id, criado: today(), ...dados });
        });
        depois && depois(id);
      },
      novo
        ? { ok: "Cadastrar" }
        : {
            del: usados
              ? null
              : () =>
                  f.mutate(`Cliente ${c.nome} excluído`, (S) => {
                    S.alenpay.clientes = S.alenpay.clientes.filter((z) => z.id !== c.id);
                  }),
            info: usados ? `Tem ${usados} contrato${usados > 1 ? "s" : ""}: para excluir, exclua os contratos antes.` : "",
          },
    );
  }
  function renderCli() {
    const A = AP();
    if (!A) return;
    const q = (inp("apCliF").value || "").trim().toLowerCase();
    const L = A.clientes
      .filter((c) => !q || [c.nome, c.cpf, c.tel].join(" ").toLowerCase().includes(q))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    inp("apCliSub").textContent = A.clientes.length
      ? `${A.clientes.length} cliente${A.clientes.length > 1 ? "s" : ""} · toque para editar`
      : "Cadastro simples para atrelar aos contratos";
    inp("apCli").innerHTML = L.length
      ? `<div class="ap-cl">${L.map((c) => {
          const ks = A.contratos.filter((k) => k.cli === c.id),
            ab = ks.filter((k) => !quitado(k)),
            dev = ab.reduce((t, k) => t + aReceber(k) + encK(k), 0),
            atr = ab.some((k) => atrasadas(k).length);
          return `<button type="button" class="c" data-cli="${c.id}"><span class="av" style="background:${corN(c.nome)}">${esc(ini(c.nome))}</span><b>${esc(c.nome)}</b><small>${ks.length ? `${ks.length} contrato${ks.length > 1 ? "s" : ""}${dev ? " · deve " + brl(dev) : " · em dia"}${atr ? ' · <span class="negt">atrasado</span>' : ""}` : esc(c.tel || c.cpf || "sem contratos")}</small></button>`;
        }).join("")}</div>`
      : `<div class="vz"><p>${q ? "Nenhum cliente com esse nome." : "Nenhum cliente cadastrado ainda."}</p>${q ? "" : '<button type="button" class="sm pri" data-go="#apNovoCli">+ Cliente</button>'}</div>`;
  }

  /* ---------- contratos ---------- */
  const r2 = (v) => Math.round((+v || 0) * 100) / 100;
  const quitado = (k) => k.parcelas.every((p) => p.pago);
  const aReceber = (k) => k.parcelas.filter((p) => !p.pago).reduce((t, p) => t + p.valor, 0);
  const atrasadas = (k) => k.parcelas.filter((p) => !p.pago && p.venc < today());
  const encargos = (k, p, em = today()) => {
    const d = Math.max(0, dias(p.venc, em));
    if (!d) return 0;
    return p.valor * ((+k.multa || 0) / 100) + p.valor * ((+k.mora || 0) / 100) * (d / 30);
  };
  // multa + mora de hoje de todas as parcelas atrasadas do contrato (atualiza sozinho a cada dia)
  const encK = (k, em = today()) => r2(atrasadas(k).reduce((t, p) => t + encargos(k, p, em), 0));
  // parte da parcela que é amortização (o resto é juros)
  const princ = (p) => Math.max(0, (+p.valor || 0) - (+p.juros || 0));
  const saldoDev = (k) => k.parcelas.filter((p) => !p.pago).reduce((t, p) => t + princ(p), 0);
  const recebidoK = (k) => k.parcelas.filter((p) => p.pago).reduce((s, p) => s + (p.pgV ?? p.valor), 0);
  const amortK = (k) => (k.amort || []).reduce((t, a) => t + (+a.v || 0), 0);
  const jurosRecK = (k) =>
    k.parcelas.filter((p) => p.pago).reduce((s, p) => s + Math.max(0, (p.pgV ?? p.valor) - princ(p)), 0);
  const ganhoK = (k) => recebidoK(k) + aReceber(k) + amortK(k) - (+k.fin || +k.valor || 0) - (+k.maq || 0);

  /* para onde vai o dinheiro de cada parcela recebida */
  const FLUXO = [
    ["repor", "Conservador: repõe a reposição, devolve seu capital e só depois vira ganho"],
    ["juros", "Juros → aportado no painel"],
    ["nada", "Não mexer no painel"],
  ];
  const fluxoDe = (k) => k.fluxo || "nada";
  const fluxoTxt = (k) =>
    fluxoDe(k) === "repor"
      ? "conservador: a parcela inteira repõe " + ((AP() && AP().repor && AP().repor.origem) || "a reposição") + ", depois devolve seu capital e só então vira ganho no aportado"
      : fluxoDe(k) === "juros"
        ? "juros vão para o aportado do painel"
        : "não mexe no painel";

  /* reposição (ex.: 50 mil tirados do C+A que você vai devolvendo) */
  const repFeito = (r) => r.movs.reduce((t, m) => t + (+m.v || 0), 0);
  const repRest = (r) => Math.max(0, r2((+r.orig || 0) - repFeito(r)));
  const repAtiva = () => {
    const A = AP();
    return A && A.repor && !A.repor.fim ? A.repor : null;
  };
  // capital do contrato ainda não recuperado (tudo que entrou do cliente abate o valor emprestado)
  const recK = (k) => recebidoK(k) + amortK(k);
  const capAberto = (k) => Math.max(0, (+k.fin || +k.valor || 0) - recK(k));
  const restAt = (A) => (A && A.repor && !A.repor.fim ? repRest(A.repor) : 0);
  // como um recebimento v seria dividido agora (chamar ANTES de marcar como pago)
  function divide(A, k, pr, jr) {
    const v = pr + jr;
    if (fluxoDe(k) === "repor") {
      const R = restAt(A),
        rp = Math.min(v, R),
        meu = Math.max(0, capAberto(k) - R), // sua parte neste contrato
        cp = Math.min(v - rp, meu);
      return { rp: r2(rp), cp: r2(cp), ap: r2(v - rp - cp) };
    }
    if (fluxoDe(k) === "juros") return { rp: 0, cp: 0, ap: r2(jr) };
    return { rp: 0, cp: 0, ap: 0 };
  }
  // dentro do mutate: lança a divisão (reposição, seu capital de volta, ganho no aportado)
  function credita(S, k, pr, jr, d, ref) {
    const c = divide(S.alenpay, k, pr, jr);
    if (c.rp > 0.004) {
      const r = S.alenpay.repor;
      r.movs.push({ id: uid(), d, v: c.rp, tipo: "parcela", ct: k.id, ref });
      if (repRest(r) <= 0.004) r.fim = d;
    }
    if (c.ap) S.aportado = r2((+S.aportado || 0) + c.ap);
    return c;
  }
  function estorna(S, k, ref, ap) {
    if (ap) S.aportado = r2((+S.aportado || 0) - ap);
    const r = S.alenpay.repor;
    if (r && r.movs.some((m) => m.ct === k.id && m.ref === ref)) {
      r.movs = r.movs.filter((m) => !(m.ct === k.id && m.ref === ref));
      if (repRest(r) > 0.004) r.fim = null;
    }
  }
  const credInfo = (c) => {
    const t = [];
    if (c.rp) t.push(brl(c.rp) + " repostos");
    if (c.cp) t.push(brl(c.cp) + " do seu capital de volta");
    if (c.ap) t.push(brl(c.ap) + " de ganho no aportado");
    return t.length ? " · " + t.join(" · ") : "";
  };

  let ctAbertos = new Set(),
    ctFiltro = "ab";
  function proxNum() {
    const y = today().slice(0, 4),
      ks = AP().contratos.filter((k) => (k.num || "").startsWith("AP-" + y));
    const mx = ks.reduce((m, k) => Math.max(m, parseInt(k.num.slice(8)) || 0), 0);
    return `AP-${y}-${String(mx + 1).padStart(3, "0")}`;
  }
  function fechar() {
    const f = F();
    if (!f || !f.need()) return;
    le();
    if (!ultimo) {
      f.toast("Informe o valor da simulação antes de fechar.");
      return;
    }
    const A = AP();
    if (!A.clientes.length) {
      cliForm(null, (id) => setTimeout(() => contratoForm(id), 60));
      return;
    }
    contratoForm();
  }
  function contratoForm(cliId) {
    const f = F(),
      A = AP(),
      R = ultimo,
      emp = R.tipo === "emp";
    const op = A.clientes
      .slice()
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
      .map((c) => [c.id, c.nome]);
    op.push(["__novo", "+ Cadastrar novo cliente"]);
    const resumo = emp
      ? `${brl(R.P)} em ${R.rows.length}x ${sim.sis === "sac" ? "(SAC) a partir de" : "de"} ${brl(R.rows[0].p)} · ${pct(R.i)} a.m. · 1º vencimento ${fdate(R.rows[0].venc)}`
      : `${brl(R.P)} em ${R.rows.length}x de ${brl(R.rows[0].p)} no cartão · taxa ${pct(R.t)}`;
    const fl = repAtiva() ? FLUXO : FLUXO.filter((x) => x[0] !== "repor");
    f.form(
      "Fechar contrato",
      [
        { k: "cli", label: "Cliente", type: "select", options: op, value: cliId || op[0][0] },
        { k: "fluxo", label: "Ao receber cada parcela", type: "select", options: fl, value: repAtiva() ? "repor" : "juros" },
        { k: "multa", label: "Multa por atraso (%)", type: "text", value: "2" },
        { k: "mora", label: "Juros de mora (% ao mês)", type: "text", value: "1" },
        { k: "obs", label: "Observações do contrato", type: "text", value: "" },
      ],
      (o) => {
        if (o.cli === "__novo") {
          setTimeout(() => cliForm(null, (id) => setTimeout(() => contratoForm(id), 60)), 60);
          return;
        }
        criar(o.cli, num(o.multa), num(o.mora), o.obs, o.fluxo);
      },
      { ok: "Fechar contrato", info: resumo + (sim.gar ? ` · garantia: ${sim.garD || "bem em penhor"}` : "") },
    );
  }
  function criar(cliId, multa, mora, obs, fluxo) {
    const f = F(),
      R = ultimo,
      c = cliDe(cliId);
    if (!c || !R) return;
    const id = uid(),
      numC = proxNum();
    const k = {
      id,
      num: numC,
      cli: cliId,
      tipo: R.tipo,
      criado: Date.now(),
      data: sim.data,
      valor: R.P,
      fin: R.F,
      iof: R.iof,
      taxa: R.i,
      tCart: R.tipo === "cart" ? R.t : null,
      n: R.rows.length,
      nOrig: R.tipo === "emp" ? +sim.n : +sim.nc,
      sis: R.tipo === "emp" ? sim.sis : "cart",
      dias: R.tipo === "emp" ? +sim.dias : 30,
      total: R.pago,
      juros: R.juros,
      ganho: R.ganho,
      maq: R.maq || 0,
      cet: R.cet,
      cdi: cdiA(),
      ex: [],
      amort: [],
      fluxo: fluxo || "juros",
      gar: sim.gar ? { desc: sim.garD || "Bem em penhor", valor: +sim.garV || 0 } : null,
      multa: multa || 0,
      mora: mora || 0,
      obs: obs || "",
      parcelas: R.rows.map((r) => ({
        n: r.k,
        venc: r.venc,
        valor: r2(r.p + r.x),
        juros: r2(r.j),
        extra: r2(r.x),
        pago: false,
      })),
    };
    f.mutate(`Contrato ${numC} fechado com ${c.nome}`, (S) => S.alenpay.contratos.unshift(k));
    ctAbertos.add(id);
    selK = id;
    try {
      localStorage.setItem("fpsa_ap_sel", id);
    } catch {}
    if (inp("apCtrBox").hidden) inp("tgApCtr").click();
    ctFiltro = "ab";
    setSeg(inp("apCtrF"), "f", "ab");
    renderTop();
    renderCtr();
    setTimeout(() => {
      const el = document.querySelector(`.ap-ct[data-id="${id}"]`);
      el && el.scrollIntoView({ behavior: RM() ? "auto" : "smooth", block: "start" });
    }, 80);
  }
  function renderCtr() {
    const A = AP();
    if (!A) return;
    const sec = inp("apCtrC");
    sec.hidden = !A.contratos.length;
    inp("apRepNova").hidden = !!repAtiva();
    if (!A.contratos.length) return;
    const ab = A.contratos.filter((k) => !quitado(k)),
      hoje = today();
    const emprestado = ab.reduce((t, k) => t + saldoDev(k), 0),
      receber = ab.reduce((t, k) => t + aReceber(k), 0),
      recebido = A.contratos.reduce((t, k) => t + recebidoK(k) + amortK(k), 0),
      jurosAb = ab.reduce((t, k) => t + k.parcelas.filter((p) => !p.pago).reduce((s, p) => s + (p.juros || 0), 0), 0),
      atrP = ab.reduce((t, k) => t + atrasadas(k).reduce((s, p) => s + p.valor, 0), 0),
      encT = ab.reduce((t, k) => t + encK(k), 0),
      atrV = atrP + encT,
      nAtr = ab.filter((k) => atrasadas(k).length).length;
    inp("apCtrSub").textContent = `${A.contratos.length} contrato${A.contratos.length > 1 ? "s" : ""} · ${ab.length} em aberto · toque num contrato para vê-lo no topo`;
    inp("apCtrKpi").innerHTML =
      `<div><span>Saldo devedor</span><b>${brl(emprestado)}</b><small>${ab.length} contrato${ab.length === 1 ? "" : "s"} em aberto</small></div>` +
      `<div><span>A receber</span><b>${brl(receber + encT)}</b><small>${brl(jurosAb)} de juros${encT ? " + " + brl(encT) + " de multa e mora" : ""}</small></div>` +
      `<div><span>Já recebido</span><b>${brl(recebido)}</b><small>parcelas e amortizações</small></div>` +
      `<div class="${atrV ? "warn" : ""}"><span>Em atraso</span><b class="${atrV ? "negt" : ""}">${brl(atrV)}</b><small>${nAtr ? `${brl(atrP)} + ${brl(encT)} de encargos · ${nAtr} contrato${nAtr > 1 ? "s" : ""}` : "tudo em dia"}</small></div>`;
    const L = A.contratos.filter((k) =>
      ctFiltro === "all" ? true : ctFiltro === "q" ? quitado(k) : ctFiltro === "atr" ? atrasadas(k).length : !quitado(k),
    );
    inp("apCtr").innerHTML = L.length
      ? L.map((k) => ctHtml(k, hoje)).join("")
      : `<div class="vz"><p>${ctFiltro === "atr" ? "Nenhum contrato atrasado." : ctFiltro === "q" ? "Nenhum contrato quitado ainda." : "Nenhum contrato em aberto."}</p></div>`;
    rolaProx();
  }
  // a lista de parcelas abre já na próxima em aberto
  function rolaProx() {
    requestAnimationFrame(() =>
      document.querySelectorAll("#apCtr .ap-ct[open] .ap-rola").forEach((r) => {
        const tr = r.querySelector("tbody tr:not(.pg)"),
          th = r.querySelector("thead");
        if (tr && !r._rolou) {
          r.scrollTop = Math.max(0, tr.offsetTop - (th ? th.offsetHeight : 0) - 4);
          r._rolou = 1;
        }
      }),
    );
  }
  function ctHtml(k, hoje) {
    const c = cliDe(k.cli) || { nome: "Cliente removido" },
      pg = k.parcelas.filter((p) => p.pago).length,
      tot = k.parcelas.length,
      q = quitado(k),
      atr = atrasadas(k),
      prox = k.parcelas.find((p) => !p.pago),
      recebido = recebidoK(k) + amortK(k),
      perc = Math.min(100, (recebido / (recebido + aReceber(k) || 1)) * 100),
      emp = k.tipo !== "cart";
    const st = q
      ? `<span class="ap-st q">Quitado</span>`
      : atr.length
        ? `<span class="ap-st atr">${atr.length} atrasada${atr.length > 1 ? "s" : ""} · +${brl(encK(k))}</span>`
        : `<span class="ap-st">Em dia</span>`;
    const tipo = k.tipo === "cart" ? "Cartão" : k.sis === "sac" ? "Empréstimo SAC" : "Empréstimo Price";
    const linhas = k.parcelas
      .map((p) => {
        const late = !p.pago && p.venc < hoje,
          d = late ? dias(p.venc, hoje) : 0,
          enc = late ? encargos(k, p) : 0;
        const cred = p.pago && (p.pgJ || p.pgR || p.pgK) ? `<small class="note"> ${credInfo({ ap: p.pgJ || 0, rp: p.pgR || 0, cp: p.pgK || 0 }).slice(3)}</small>` : "";
        return `<tr class="${p.pago ? "pg" : late ? "atr" : ""}"><td>${p.n}/${tot}</td><td>${fdate(p.venc)}</td><td class="n">${brl(p.valor)}</td><td class="n ap-mo">${brl(p.juros || 0)}</td><td class="n ap-mo">${brl(princ(p))}</td><td class="ap-mo">${p.pago ? `pago ${fdate(p.pgEm)}${p.pgV != null && Math.abs(p.pgV - p.valor) > 0.005 ? " · " + brl(p.pgV) : ""}${cred}` : late ? `<span class="negt">${d} dia${d > 1 ? "s" : ""} · ${brl(p.valor + enc)} c/ encargos</span>` : p.venc === hoje ? "vence hoje" : ""}</td><td class="n"><button type="button" class="ap-pay ${p.pago ? "on" : late ? "late" : ""}" data-pay="${k.id}" data-n="${p.n}" aria-label="${p.pago ? "Desfazer pagamento" : "Registrar pagamento"} da parcela ${p.n}">${p.pago ? "✓" : ""}</button></td></tr>`;
      })
      .join("");
    const amz = (k.amort || []).length
      ? `<div class="ap-amzl">${k.amort
          .map(
            (a) =>
              `<div><b>${brl(a.v)}</b> em ${fdate(a.d)} · ${a.modo === "parcela" ? "reduziu a parcela" : "reduziu o prazo"}${a.antes != null ? ` (${a.antes} → ${a.depois} parcelas em aberto)` : ""}${credInfo({ ap: a.ap || 0, rp: a.rp || 0, cp: a.cp || 0 })}</div>`,
          )
          .join("")}</div>`
      : "";
    return `<details class="ap-ct${k.id === (ctAtual() || {}).id ? " sel" : ""}" data-id="${k.id}" ${ctAbertos.has(k.id) ? "open" : ""}>
<summary><div class="t1"><b>${esc(c.nome)}</b><small>${esc(k.num)} · ${tipo} · ${fdate(k.data)}</small></div>
<div class="v"><b>${brl(k.valor)}</b><small>${pg} de ${tot} pagas</small></div>
<div class="v hm">${prox ? `<b>${brl(prox.valor)}</b><small>próxima ${fdate(prox.venc)}</small>` : `<b>${brl(recebido)}</b><small>recebido</small>`}</div>
<div>${st}</div><div class="pr"><i style="width:${perc}%"></i></div></summary>
<div class="bd"><div class="tools">
<button type="button" class="sm pri" data-pdf="${k.id}">Contrato em PDF</button>
${q || !emp ? "" : `<button type="button" class="sm" data-amz="${k.id}">Amortizar</button>`}
${q ? "" : `<button type="button" class="sm" data-quit="${k.id}">Quitar antecipado</button>`}
<button type="button" class="sm" data-ced="${k.id}">Editar</button></div>
<p class="note note-w">${brl(k.total)} no total · ${k.tipo === "cart" ? `taxa ${pct(k.tCart)} (${pct(k.taxa)} a.m.)` : `${pct(k.taxa)} a.m. · CET ${pct(k.cet)} a.m.`} · saldo devedor ${brl(saldoDev(k))} · multa ${dec(k.multa, 1)}% + mora ${dec(k.mora, 1)}% a.m. · ao receber: ${fluxoTxt(k)}${k.gar ? ` · garantia: ${esc(k.gar.desc)}${k.gar.valor ? " (" + brl(k.gar.valor) + ")" : ""}` : ""}${k.obs ? " · " + esc(k.obs) : ""}</p>
${amz}
<div class="rola ap-rola"><table class="ap-t"><thead><tr><th>Parcela</th><th>Vencimento</th><th class="n">Valor</th><th class="n ap-mo">Juros</th><th class="n ap-mo">Amortização</th><th class="ap-mo">Situação</th><th class="n">Pago</th></tr></thead><tbody>${linhas}</tbody></table></div></div></details>`;
  }
  const ctDe = (id) => AP().contratos.find((k) => k.id === id);
  const kS = (S, id) => S.alenpay.contratos.find((x) => x.id === id);
  function pagar(id, n) {
    const f = F(),
      k = ctDe(id),
      p = k && k.parcelas.find((x) => x.n === n),
      c = cliDe(k && k.cli) || { nome: "" };
    if (!p) return;
    if (p.pago) {
      const volta = (p.pgJ || 0) + (p.pgR || 0);
      f.mutate(
        `Pagamento da parcela ${n}/${k.parcelas.length} de ${c.nome} desfeito${volta ? " (estornado do painel e da reposição)" : ""}`,
        (S) => {
          const kk = kS(S, id),
            z = kk.parcelas.find((x) => x.n === n);
          estorna(S, kk, "p" + n, z.pgJ || 0);
          z.pago = false;
          delete z.pgEm;
          delete z.pgV;
          delete z.pgJ;
          delete z.pgR;
          delete z.pgK;
        },
      );
      return;
    }
    const enc = encargos(k, p),
      fx = fluxoDe(k);
    f.form(
      `Receber parcela ${n}/${k.parcelas.length}`,
      [
        { k: "v", label: "Valor recebido (R$)", type: "money", value: (Math.round((p.valor + enc) * 100) / 100).toFixed(2), req: 1 },
        { k: "d", label: "Data do pagamento", type: "date", value: today(), req: 1 },
      ],
      (o) => {
        let cr = { ap: 0, rp: 0 };
        f.mutate(`Parcela ${n}/${k.parcelas.length} de ${c.nome} recebida`, (S) => {
          const kk = kS(S, id),
            z = kk.parcelas.find((x) => x.n === n),
            v = +o.v || 0,
            pr = Math.min(v, princ(z));
          cr = credita(S, kk, pr, v - pr, o.d || today(), "p" + n);
          z.pago = true;
          z.pgEm = o.d || today();
          z.pgV = o.v;
          z.pgJ = cr.ap;
          z.pgR = cr.rp;
          z.pgK = cr.cp;
        });
        if (cr.ap || cr.rp || cr.cp) F().toast(`Parcela ${n} recebida${credInfo(cr)}`);
        fimRep();
      },
      {
        ok: "Registrar",
        info:
          `${c.nome} · vencimento ${fdate(p.venc)} · parcela ${brl(p.valor)} (${brl(p.juros || 0)} juros + ${brl(princ(p))} amortização)${enc ? ` + ${brl(enc)} de multa e mora` : ""}` +
          (fx === "nada"
            ? ""
            : (() => {
                const c = divide(AP(), k, princ(p), p.valor + enc - princ(p));
                return ` · Ao registrar ${brl(p.valor + enc)}:${credInfo(c).slice(2)}.`;
              })()),
      },
    );
  }
  function quitar(id) {
    const f = F(),
      k = ctDe(id),
      c = cliDe(k.cli) || { nome: "" },
      hoje = today(),
      ab = k.parcelas.filter((p) => !p.pago);
    const pv = ab.map((p) => {
      const d = dias(hoje, p.venc);
      return d <= 0 ? p.valor + encargos(k, p) : p.valor / Math.pow(1 + k.taxa, d / 30);
    });
    const saldo = pv.reduce((a, b) => a + b, 0),
      nominal = ab.reduce((t, p) => t + p.valor, 0);
    f.form(
      `Quitar ${k.num}`,
      [
        { k: "v", label: "Valor da quitação (R$)", type: "money", value: (Math.round(saldo * 100) / 100).toFixed(2), req: 1 },
        { k: "d", label: "Data", type: "date", value: hoje, req: 1 },
      ],
      (o) => {
        f.mutate(`Contrato ${k.num} de ${c.nome} quitado`, (S) => {
          const z = kS(S, id),
            r = saldo ? o.v / saldo : 1;
          let i = 0;
          for (const p of z.parcelas)
            if (!p.pago) {
              const v = r2(pv[i++] * r),
                pr = Math.min(v, princ(p)),
                cr = credita(S, z, pr, v - pr, o.d || hoje, "p" + p.n);
              p.pago = true;
              p.pgEm = o.d || hoje;
              p.pgV = v;
              p.pgJ = cr.ap;
              p.pgR = cr.rp;
              p.pgK = cr.cp;
            }
          z.quitadoEm = o.d || hoje;
        });
        fimRep();
      },
      {
        ok: "Quitar",
        info: `${ab.length} parcela${ab.length > 1 ? "s" : ""} em aberto somam ${brl(nominal)}. Trazendo a valor presente a ${pct(k.taxa)} a.m., o saldo hoje é ${brl(saldo)}: desconto de ${brl(nominal - saldo)} nos juros futuros.${fluxoDe(k) === "nada" ? "" : " Ao quitar: " + fluxoTxt(k) + "."}`,
      },
    );
  }
  // recalcula as parcelas em aberto depois de uma amortização extra (dentro do mutate)
  function reamortiza(z, v, modo) {
    const ab = z.parcelas.filter((p) => !p.pago).sort((a, b) => a.n - b.n),
      m = ab.length,
      i = +z.taxa || 0,
      sac = z.sis === "sac";
    if (!m) return { antes: 0, depois: 0 };
    let bal = ab.reduce((t, p) => t + princ(p), 0) - v,
      pmt,
      am;
    if (modo === "parcela") {
      pmt = i ? (bal * i) / (1 - Math.pow(1 + i, -m)) : bal / m;
      am = bal / m;
    } else {
      pmt = ab[0].valor - (ab[0].extra || 0);
      am = princ(ab[0]) - (ab[0].extra || 0);
    }
    const novas = [];
    for (let q = 0; q < m && bal > 0.005; q++) {
      const j = bal * i;
      let a = sac ? am : pmt - j;
      if (!(a > 0) || a > bal || q === m - 1) a = bal;
      bal -= a;
      novas.push({ n: ab[q].n, venc: ab[q].venc, valor: r2(a + j), juros: r2(j), extra: 0, pago: false });
    }
    z.parcelas = z.parcelas
      .filter((p) => p.pago)
      .concat(novas)
      .sort((a, b) => a.n - b.n);
    z.n = z.parcelas.length;
    z.total = r2(recebidoK(z) + aReceber(z) + amortK(z) + v);
    z.juros = r2(z.total - (+z.fin || +z.valor));
    z.ganho = r2(z.juros - (+z.maq || 0));
    return { antes: m, depois: novas.length };
  }
  function amortizar(id) {
    const f = F(),
      k = ctDe(id),
      c = cliDe(k.cli) || { nome: "" },
      B = saldoDev(k),
      ab = k.parcelas.filter((p) => !p.pago).length;
    f.form(
      `Amortizar ${k.num}`,
      [
        { k: "v", label: "Valor da amortização (R$)", type: "money", value: "", req: 1 },
        { k: "d", label: "Data em que recebeu", type: "date", value: today(), req: 1 },
        {
          k: "m",
          label: "Efeito",
          type: "radio",
          options: [
            ["prazo", "Reduzir prazo", "mesma parcela, termina antes (economiza mais juros)"],
            ["parcela", "Reduzir parcela", "mesmo número de parcelas, valor menor"],
          ],
          value: "prazo",
        },
      ],
      (o) => {
        const v = Math.min(+o.v || 0, B);
        if (!(v > 0)) return;
        let res = null;
        f.mutate(`Amortização de ${brl(v)} no contrato ${k.num} de ${c.nome}`, (S) => {
          const z = kS(S, id),
            aid = uid(),
            d = o.d || today();
          const cr = credita(S, z, v, 0, d, "a" + aid);
          res = reamortiza(z, v, o.m);
          z.amort = z.amort || [];
          z.amort.push({ id: aid, d, v: r2(v), modo: o.m, ap: cr.ap, rp: cr.rp, cp: cr.cp, antes: res.antes, depois: res.depois });
          if (z.parcelas.every((p) => p.pago)) z.quitadoEm = d;
        });
        fimRep();
      },
      {
        ok: "Amortizar",
        info: `${c.nome} · saldo devedor hoje ${brl(B)} (parte de amortização das ${ab} parcelas em aberto). O valor abate esse saldo e as parcelas em aberto são recalculadas a ${pct(k.taxa)} a.m.${fluxoDe(k) === "repor" ? " Conservador: o valor repõe a reposição primeiro, depois devolve seu capital e só o que passar disso vira ganho." : fluxoDe(k) === "juros" ? " Amortização é devolução do capital: não soma no aportado." : ""}`,
      },
    );
  }
  function editarCt(id) {
    const f = F(),
      k = ctDe(id),
      c = cliDe(k.cli) || { nome: "" };
    const temRep = (AP().repor && !AP().repor.fim) || fluxoDe(k) === "repor";
    f.form(
      `Contrato ${k.num}`,
      [
        { k: "fluxo", label: "Ao receber cada parcela", type: "select", options: temRep ? FLUXO : FLUXO.filter((x) => x[0] !== "repor"), value: fluxoDe(k) },
        { k: "multa", label: "Multa por atraso (%)", type: "text", value: dec(k.multa, 2) },
        { k: "mora", label: "Juros de mora (% ao mês)", type: "text", value: dec(k.mora, 2) },
        { k: "gd", label: "Garantia (deixe vazio se não tiver)", type: "text", value: k.gar ? k.gar.desc : "" },
        { k: "gv", label: "Valor do bem (R$)", type: "money", value: k.gar && k.gar.valor ? k.gar.valor : "" },
        { k: "obs", label: "Observações", type: "text", value: k.obs },
      ],
      (o) =>
        f.mutate(`Contrato ${k.num} atualizado`, (S) => {
          const z = kS(S, id);
          z.fluxo = o.fluxo || "nada";
          z.multa = num(o.multa);
          z.mora = num(o.mora);
          z.gar = o.gd ? { desc: o.gd, valor: o.gv || 0 } : null;
          z.obs = o.obs;
        }),
      {
        info: `${c.nome} · ${brl(k.valor)} em ${k.n}x · mudar o destino vale para os próximos pagamentos`,
        del: () =>
          f.mutate(`Contrato ${k.num} de ${c.nome} excluído (lançamentos no painel e na reposição estornados)`, (S) => {
            const z = kS(S, id);
            z.parcelas.filter((p) => p.pago).forEach((p) => estorna(S, z, "p" + p.n, p.pgJ || 0));
            (z.amort || []).forEach((a) => estorna(S, z, "a" + a.id, a.ap || 0));
            S.alenpay.contratos = S.alenpay.contratos.filter((x) => x.id !== id);
          }),
      },
    );
  }

  /* ---------- contrato no topo (KPIs + gráfico) ---------- */
  let selK = null;
  try {
    selK = localStorage.getItem("fpsa_ap_sel");
  } catch {}
  function ctAtual() {
    const A = AP();
    if (!A || !A.contratos.length) return null;
    return A.contratos.find((k) => k.id === selK) || A.contratos.find((k) => !quitado(k)) || A.contratos[0];
  }
  function serieCt(k) {
    const B0 = k.parcelas.reduce((t, p) => t + princ(p), 0) + amortK(k);
    const ev = k.parcelas.map((p) => ({
      d: Math.max(0, dias(k.data, p.pago && p.pgEm && p.pgEm < p.venc ? p.pgEm : p.venc)),
      p: p.pago ? (p.pgV ?? p.valor) : p.valor,
      x: 0,
      pr: princ(p),
    }));
    (k.amort || []).forEach((a) => ev.push({ d: Math.max(0, dias(k.data, a.d)), p: 0, x: +a.v, pr: +a.v }));
    ev.sort((a, b) => a.d - b.d);
    let bal = B0;
    const rows = ev.map((e, q) => {
      bal -= e.pr;
      return { k: q + 1, d: e.d, p: e.p, x: e.x, bal: Math.max(0, bal) };
    });
    const G = serie({ tipo: "emp", P: k.valor, F: B0, i: +k.taxa || 0, rows }, +k.cdi || cdiA());
    G.zero = "início";
    G.hoje = dias(k.data, today());
    G.F = B0;
    return G;
  }
  // vencimento em que as próximas parcelas (inteiras) somam pelo menos "alvo"
  function quandoCobre(parcelas, alvo) {
    if (alvo <= 0.004) return null;
    let acc = 0;
    for (const p of parcelas.filter((x) => !x.pago).sort((a, b) => (a.venc < b.venc ? -1 : 1))) {
      acc += p.valor;
      if (acc >= alvo - 0.004) return p.venc;
    }
    return null;
  }
  const mesAno = (iso) => (iso ? fdate(iso).slice(3) : "—");
  function renderTop() {
    const A = AP(),
      sec = inp("apTopC"),
      k = ctAtual();
    sec.hidden = !k;
    if (!k) return;
    const c = cliDe(k.cli) || { nome: "Cliente removido" },
      L = A.contratos.slice().sort((a, b) => quitado(a) - quitado(b));
    inp("apKsel").innerHTML =
      L.length > 1
        ? L.map(
            (x) =>
              `<button type="button" data-sel="${x.id}" class="${x.id === k.id ? "on" : ""}" aria-pressed="${x.id === k.id}">${esc((cliDe(x.cli) || { nome: "?" }).nome.split(" ")[0])} · ${esc(x.num.slice(-3))}${quitado(x) ? " ✓" : ""}</button>`,
          ).join("")
        : "";
    const tipo = k.tipo === "cart" ? "Cartão" : k.sis === "sac" ? "SAC" : "Price";
    inp("apTopT").textContent = `${c.nome} · ${k.num}`;
    inp("apTopSub").textContent = `${tipo} · ${brl(k.valor)} liberados em ${fdate(k.data)} · ${k.parcelas.length}x · ${pct(k.taxa)} a.m.`;
    const G = serieCt(k),
      pg = k.parcelas.filter((p) => p.pago).length,
      tot = k.parcelas.length,
      prox = k.parcelas.find((p) => !p.pago),
      atr = atrasadas(k),
      ganho = ganhoK(k),
      jr = jurosRecK(k),
      sd = saldoDev(k),
      extra = G.empF - G.cdiF,
      rendCdi = G.cdiF - G.F,
      meses = Math.max(1, Math.round(G.H / 30.4375));
    const t = [
      ["ap-hi", "AlenBank ganha neste contrato", brl(ganho), `${pct(ganho / (k.valor || 1), 1)} sobre ${brl(k.valor)} em ${meses} meses`],
      fluxoDe(k) === "repor"
        ? (() => {
            const ga = k.parcelas.reduce((t, p) => t + (p.pgJ || 0), 0) + (k.amort || []).reduce((t, a) => t + (a.ap || 0), 0),
              falta = capAberto(k),
              q = quandoCobre(k.parcelas, falta);
            return ["", "Ganho já no aportado", brl(ga), falta > 0.004 ? `conservador · começa em ${mesAno(q)} (faltam ${brl(falta)} de capital)` : `capital recuperado · ${pg} de ${tot} pagas`];
          })()
        : ["", "Juros já recebidos", brl(jr), `${pg} de ${tot} parcelas pagas${fluxoDe(k) !== "nada" ? " · vão pro aportado" : ""}`],
      ["", "Saldo devedor", brl(sd), `a receber ${brl(aReceber(k))} com juros`],
      atr.length
        ? ["ap-dn", "Em atraso", brl(atr.reduce((s, p) => s + p.valor + encargos(k, p), 0)), `${atr.length} parcela${atr.length > 1 ? "s" : ""} · desde ${fdate(atr[0].venc)}`]
        : ["", prox ? "Próxima parcela" : "Contrato", prox ? brl(prox.valor) : "Quitado", prox ? `vence ${fdate(prox.venc)} · ${prox.n}/${tot}` : fdate(k.quitadoEm)],
      [extra >= 0 ? "ap-up" : "ap-dn", "Ganho acima do CDI", `${extra >= 0 ? "+" : "−"}${brl(Math.abs(extra))}`, `no CDI ${pct(+k.cdi || cdiA())} renderia ${brl(rendCdi)}`],
    ];
    inp("apCKpi").innerHTML = t
      .map(
        ([cl, a, b, s]) =>
          `<div class="${cl}"><span>${a}</span><b class="${cl === "ap-up" ? "pos" : cl === "ap-dn" ? "negt" : ""}">${b}</b><small>${s}</small></div>`,
      )
      .join("");
    inp("apCLeg").innerHTML = LEG;
    inp("apCGrafSub").textContent = `· ${brl(+k.fin || G.F)} emprestados a ${c.nome.split(" ")[0]} ou aplicados por ${meses} meses`;
    inp("apCGrafNota").innerHTML = `No fim: <b>${brl(G.empF)}</b> emprestando × <b>${brl(G.cdiF)}</b> no CDI <span title="Usa as parcelas reais do contrato (pagas, em aberto e amortizações), reaplicadas no CDI conforme entram. Não considera inadimplência.">ⓘ</span>`;
    gCt.draw(G);
  }

  /* ---------- reposição ---------- */
  function semente() {
    // configuração inicial: 50 mil tirados do C+A para o contrato de 50 mil (Talita)
    const A = AP();
    if (!A || "repor" in A) return;
    const k = A.contratos.find((x) => x.tipo === "emp" && Math.abs(x.valor - 50000) < 0.01 && !quitado(x));
    if (!k) return;
    A.repor = { id: uid(), orig: 50000, origem: "C+A", desde: "2027-01-01", movs: [], fim: null };
    if (!k.fluxo) k.fluxo = "repor";
  }
  function fimRep() {
    const A = AP();
    if (A && A.repor && A.repor.fim && !A.repor.avisado) {
      A.repor.avisado = 1;
      setTimeout(() => F().toast(`${A.repor.origem} reposto 100% (${brl(A.repor.orig)}). O bloco da reposição saiu da tela.`), 900);
    }
  }
  function renderRep() {
    const A = AP(),
      sec = inp("apRepC"),
      r = A && A.repor;
    sec.hidden = !(r && !r.fim);
    if (sec.hidden) return;
    const feito = repFeito(r),
      rest = repRest(r),
      pc = r.orig ? Math.min(1, feito / r.orig) : 0,
      man = r.movs.filter((m) => m.tipo === "manual"),
      vMan = man.reduce((t, m) => t + m.v, 0),
      vPar = feito - vMan,
      ligados = A.contratos.filter((k) => fluxoDe(k) === "repor" && !quitado(k));
    // conservador: a parcela inteira dos contratos ligados abate o que falta
    const futuras = ligados.flatMap((k) => k.parcelas),
      quando = quandoCobre(futuras, rest),
      meu = FC.alenpayMeu(D()).v,
      capTot = ligados.reduce((t, k) => t + capAberto(k), 0),
      ganhoEm = quandoCobre(futuras, capTot),
      p1 = futuras.filter((p) => !p.pago).sort((a, b) => (a.venc < b.venc ? -1 : 1))[0];
    inp("apRepT").textContent = `Reposição ${r.origem}`;
    inp("apRepSub").textContent = `${brl(r.orig)} tirados do ${r.origem}${ligados.length ? " para " + ligados.map((k) => k.num).join(", ") : ""} · repondo desde ${fdate(r.desde)} · o painel não muda`;
    inp("apRepBar").firstElementChild.style.width = pc * 100 + "%";
    inp("apRepKpi").innerHTML =
      `<div class="ap-hi"><span>Falta repor no ${esc(r.origem)}</span><b>${brl(rest)}</b><small>${pct(1 - pc, 1)} de ${brl(r.orig)}</small></div>` +
      `<div><span>Sua parte do empréstimo</span><b class="pos">${brl(meu)}</b><small>conta como Emprestado no painel</small></div>` +
      `<div><span>Seus aportes</span><b>${brl(vMan)}</b><small>${man.length} “+ Repor”</small></div>` +
      `<div><span>Pelas parcelas</span><b>${brl(vPar)}</b><small>parcela inteira abate aqui</small></div>` +
      `<div><span>Só com as parcelas</span><b>${mesAno(quando)}</b><small>${p1 ? `${brl(p1.valor)}/mês · ganho começa em ${mesAno(ganhoEm)}` : "sem contrato ligado"}</small></div>`;
    inp("apRepNota").textContent = `Modelo conservador. Cada parcela paga abate inteira aqui. Cada “+ Repor” sai do seu Disponível e vira a sua parte do empréstimo (Emprestado no painel; o patrimônio não muda). Quando o ${r.origem} zerar, as parcelas devolvem a sua parte para o Disponível, e só depois de recuperar todo o capital viram ganho no Total aportado. O Balanço ${r.origem} do painel não muda. Ao chegar em 100%, este bloco some sozinho.`;
    const nm = (m) => {
      if (m.tipo === "manual") return "Aporte" + (m.obs ? " · " + esc(m.obs) : "");
      const k = A.contratos.find((x) => x.id === m.ct);
      return (String(m.ref).startsWith("a") ? "Amortização extra" : `Parcela ${String(m.ref).slice(1)}`) + (k ? " · " + esc(k.num) : "");
    };
    const mv = r.movs.slice().sort((a, b) => (a.d < b.d ? 1 : -1));
    inp("apRepHN").textContent = mv.length ? `${mv.length} movimento${mv.length > 1 ? "s" : ""}` : "nenhum ainda";
    inp("apRepT2").innerHTML = mv.length
      ? `<thead><tr><th>Data</th><th>Origem</th><th class="n">Valor</th><th></th></tr></thead><tbody>${mv
          .map(
            (m) =>
              `<tr><td>${fdate(m.d)}</td><td>${nm(m)}</td><td class="n">${brl(m.v)}</td><td class="n">${m.tipo === "manual" ? `<button type="button" class="sm" data-rdel="${m.id}" aria-label="Remover aporte">✕</button>` : ""}</td></tr>`,
          )
          .join("")}</tbody>`
      : `<tbody><tr><td class="empty">Nada reposto ainda. O primeiro aporte está previsto para ${fdate(r.desde)}.</td></tr></tbody>`;
  }
  function repAdd() {
    const f = F(),
      r = repAtiva();
    if (!f || !f.need() || !r) return;
    const rest = repRest(r);
    f.form(
      `Repor ${r.origem}`,
      [
        { k: "v", label: "Valor aportado no " + r.origem + " (R$)", type: "money", value: "", req: 1 },
        { k: "d", label: "Data", type: "date", value: today(), req: 1 },
        { k: "obs", label: "Observação (opcional)", type: "text", value: "" },
      ],
      (o) => {
        const v = Math.min(+o.v || 0, rest);
        if (!(v > 0)) return;
        f.mutate(`Reposição ${r.origem}: +${brl(v)} (falta ${brl(rest - v)})`, (S) => {
          const z = S.alenpay.repor;
          z.movs.push({ id: uid(), d: o.d || today(), v: r2(v), tipo: "manual", obs: o.obs || "" });
          if (repRest(z) <= 0.004) z.fim = o.d || today();
        });
        fimRep();
      },
      { ok: "Repor", info: `Falta ${brl(rest)}. O valor sai do seu Disponível e vira a sua parte do empréstimo (Emprestado no painel). Total aportado, patrimônio e Balanço C + A não mudam: lance antes no aportado o dinheiro novo do mês.` },
    );
  }
  function repForm(novo) {
    const f = F();
    if (!f || !f.need()) return;
    const r = novo ? { orig: 50000, origem: "C+A", desde: today() } : AP().repor;
    f.form(
      novo ? "Nova reposição" : `Reposição ${r.origem}`,
      [
        { k: "orig", label: "Valor retirado (R$)", type: "money", value: r.orig, req: 1 },
        { k: "origem", label: "De onde saiu", type: "text", value: r.origem, req: 1 },
        { k: "desde", label: "Começo da reposição", type: "date", value: r.desde },
      ],
      (o) =>
        f.mutate(novo ? `Reposição ${o.origem} de ${brl(o.orig)} criada` : `Reposição ${o.origem} atualizada`, (S) => {
          if (novo) S.alenpay.repor = { id: uid(), orig: o.orig, origem: o.origem, desde: o.desde || today(), movs: [], fim: null };
          else {
            Object.assign(S.alenpay.repor, { orig: o.orig, origem: o.origem, desde: o.desde || S.alenpay.repor.desde });
            S.alenpay.repor.fim = repRest(S.alenpay.repor) <= 0.004 ? today() : null;
          }
        }),
      novo
        ? { ok: "Criar", info: "Dinheiro que você tirou de algum lugar (sem mexer no painel) e vai devolvendo com aportes e com a amortização dos contratos marcados para repor." }
        : {
            info: `Já reposto ${brl(repFeito(r))}. Excluir apaga a reposição e os movimentos dela (o aportado do painel não muda).`,
            del: () =>
              f.mutate(`Reposição ${r.origem} excluída`, (S) => {
                S.alenpay.repor = null;
              }),
          },
    );
  }

  const credor = () => ({
    nome: "Patrick Souza de Alencar",
    doc: "",
    end: "",
    cidade: "Belém/PA",
    ...((AP() && AP().cfg.credor) || {}),
  });
  function credorForm() {
    const f = F(),
      c = credor();
    f.form(
      "Dados do credor",
      [
        { k: "nome", label: "Nome ou razão social", type: "text", value: c.nome, req: 1 },
        { k: "doc", label: "CPF ou CNPJ", type: "text", value: c.doc },
        { k: "end", label: "Endereço", type: "text", value: c.end },
        { k: "cidade", label: "Cidade/UF (foro do contrato)", type: "text", value: c.cidade },
      ],
      (o) => f.mutate("Dados do credor atualizados", (S) => (S.alenpay.cfg.credor = o)),
      { info: "Aparecem no cabeçalho e nas assinaturas de todos os contratos AlenPay." },
    );
  }

  /* ---------- contrato em PDF ---------- */
  function pdfContrato(id) {
    const f = F(),
      k = ctDe(id),
      c = cliDe(k.cli) || {},
      cr = credor();
    f.pdfGo(() => {
      const P = f.pdfDoc(),
        d = P.d,
        L = P.L,
        W = P.W;
      const txt = (s) => String(s ?? "").replace(/ | /g, " ");
      const para = (s, o = {}) => {
        d.setFont("helvetica", o.b ? "bold" : "normal");
        d.setFontSize(o.sz || 10);
        d.setTextColor(30, 34, 42);
        for (const ln of d.splitTextToSize(txt(s), W)) {
          P.need(5.2);
          d.text(ln, L, P.y);
          P.y += 5.2;
        }
        P.y += o.gap ?? 2;
      };
      const cartao = k.tipo === "cart",
        ext = f.extenso ? f.extenso(k.valor) : "";
      // cabeçalho
      P.box(24, [36, 87, 230]);
      d.setTextColor(255, 255, 255);
      d.setFont("helvetica", "bold");
      d.setFontSize(17);
      d.text("ALENBANK", L + 6, P.y + 10);
      d.setFontSize(9);
      d.setFont("helvetica", "normal");
      d.text("AlenPay · Digital Bank", L + 6, P.y + 16);
      d.setFont("helvetica", "bold");
      d.setFontSize(11);
      d.text(txt(k.num), P.R - 6, P.y + 10, { align: "right" });
      d.setFont("helvetica", "normal");
      d.setFontSize(9);
      d.text(txt("Emitido em " + fdate(today())), P.R - 6, P.y + 16, { align: "right" });
      P.y += 34;
      para(cartao ? "CONTRATO DE CRÉDITO PESSOAL COM PAGAMENTO PARCELADO EM CARTÃO" : "CONTRATO DE EMPRÉSTIMO DE DINHEIRO (MÚTUO) COM PAGAMENTO PARCELADO", { b: 1, sz: 12, gap: 4 });
      para(`CREDOR: ${cr.nome}${cr.doc ? ", CPF/CNPJ " + cr.doc : ""}${cr.end ? ", com endereço em " + cr.end : ""}, doravante CREDOR.`);
      para(`DEVEDOR: ${c.nome || "_______________"}${c.cpf ? ", CPF " + c.cpf : ", CPF _______________"}${c.end ? ", residente em " + c.end : ""}${c.tel ? ", telefone " + c.tel : ""}, doravante DEVEDOR.`, { gap: 4 });
      const cl = [];
      cl.push(
        `OBJETO. O CREDOR entrega ao DEVEDOR, em ${fdate(k.data)}, a quantia de ${brl(k.valor)}${ext ? " (" + ext + ")" : ""}, que o DEVEDOR declara receber.`,
      );
      if (cartao)
        cl.push(
          `PAGAMENTO. O DEVEDOR pagará ${brl(k.total)} em ${k.n} parcela${k.n > 1 ? "s" : ""} mensais de ${brl(k.parcelas[0].valor)} no cartão de crédito, correspondente ao valor recebido acrescido da taxa de parcelamento de ${pct(k.tCart)}, equivalente a ${pct(k.taxa)} ao mês. A primeira parcela vence em ${fdate(k.parcelas[0].venc)}.`,
        );
      else
        cl.push(
          `PAGAMENTO. O DEVEDOR pagará ${k.n} parcela${k.n > 1 ? "s" : ""} mensais e sucessivas pelo sistema ${k.sis === "sac" ? "SAC (amortização constante, parcelas decrescentes)" : "Price (parcelas fixas de " + brl(k.parcelas[0].valor) + ")"}, vencendo a primeira em ${fdate(k.parcelas[0].venc)} e as demais no mesmo dia dos meses seguintes, conforme o quadro anexo, totalizando ${brl(k.total)}.`,
        );
      if (!cartao)
        cl.push(
          `JUROS E CUSTO. Incidem juros remuneratórios de ${pct(k.taxa)} ao mês (${pct(Math.pow(1 + k.taxa, 12) - 1)} ao ano), capitalizados mensalmente. Custo efetivo total: ${pct(k.cet)} ao mês${k.iof ? `, incluído IOF de ${brl(k.iof)}` : ""}.`,
        );
      cl.push(
        `ATRASO. A parcela paga após o vencimento terá multa de ${dec(k.multa, 2)}% e juros de mora de ${dec(k.mora, 2)}% ao mês, calculados por dia de atraso.`,
      );
      cl.push(
        "ANTECIPAÇÃO. O DEVEDOR pode antecipar o pagamento de parcelas ou quitar o saldo a qualquer tempo, com redução proporcional dos juros, trazendo as parcelas a valor presente pela taxa deste contrato.",
      );
      cl.push(
        k.gar
          ? `GARANTIA. Em garantia do pagamento, o DEVEDOR dá em penhor o seguinte bem: ${k.gar.desc}${k.gar.valor ? ", avaliado em " + brl(k.gar.valor) : ""}, que permanece vinculado a este contrato até a quitação total.`
          : "GARANTIA. Este contrato não possui garantia real.",
      );
      cl.push(
        "VENCIMENTO ANTECIPADO. A falta de pagamento de duas parcelas consecutivas autoriza o CREDOR a considerar vencida toda a dívida e cobrar o saldo devedor com os encargos acima.",
      );
      if (k.obs) cl.push("CONDIÇÕES ADICIONAIS. " + k.obs);
      cl.push(`FORO. Fica eleito o foro da comarca de ${cr.cidade || "_______________"} para resolver questões deste contrato.`);
      cl.forEach((s, i) => para(`Cláusula ${i + 1}ª. ${s}`));
      // quadro de parcelas
      P.y += 2;
      para("QUADRO DE PARCELAS", { b: 1, sz: 11, gap: 1 });
      const cols = [L, L + 22, L + 62, L + 112, P.R];
      const cab = () => {
        P.need(9);
        d.setFont("helvetica", "bold");
        d.setFontSize(9);
        d.setTextColor(90, 96, 106);
        d.text("Nº", cols[0], P.y);
        d.text("Vencimento", cols[1], P.y);
        d.text("Valor", cols[3] - 4, P.y, { align: "right" });
        d.text("Juros incluídos", P.R, P.y, { align: "right" });
        P.y += 2;
        P.line();
        P.y += 4.5;
      };
      cab();
      d.setFont("helvetica", "normal");
      for (const p of k.parcelas) {
        if (P.y + 5 > 282) {
          d.addPage();
          P.y = 18;
          cab();
          d.setFont("helvetica", "normal");
        }
        d.setFontSize(9.5);
        d.setTextColor(30, 34, 42);
        d.text(`${p.n}/${k.parcelas.length}`, cols[0], P.y);
        d.text(fdate(p.venc), cols[1], P.y);
        d.text(txt(brl(p.valor)), cols[3] - 4, P.y, { align: "right" });
        d.text(txt(brl(p.juros || 0)), P.R, P.y, { align: "right" });
        P.y += 5;
      }
      P.line();
      P.y += 5;
      d.setFont("helvetica", "bold");
      d.text("Total", cols[0], P.y);
      d.text(txt(brl(k.total)), cols[3] - 4, P.y, { align: "right" });
      P.y += 12;
      // assinaturas
      P.need(60);
      para(`${cr.cidade || "_______________"}, ${fdate(k.data)}.`, { gap: 14 });
      const ass = (nome, doc, x) => {
        d.setDrawColor(120, 124, 130);
        d.line(x, P.y, x + 78, P.y);
        d.setFont("helvetica", "normal");
        d.setFontSize(9);
        d.setTextColor(30, 34, 42);
        d.text(txt(nome || ""), x, P.y + 5);
        d.setTextColor(110, 114, 120);
        d.text(txt(doc || ""), x, P.y + 10);
      };
      ass(cr.nome, "CREDOR" + (cr.doc ? " · " + cr.doc : ""), L);
      ass(c.nome, "DEVEDOR" + (c.cpf ? " · " + c.cpf : ""), L + 96);
      P.y += 30;
      ass("Testemunha 1", "CPF", L);
      ass("Testemunha 2", "CPF", L + 96);
      P.y += 18;
      d.setFontSize(7.5);
      d.setTextColor(140, 144, 150);
      d.text("Modelo gerado pelo AlenBank. Revise as cláusulas com um advogado antes de assinar.", L, Math.min(P.y, 286));
      const slug = String(c.nome || "cliente")
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/[^A-Za-z0-9]+/g, " ")
        .trim();
      f.pdfOut(P, `Contrato ${k.num} ${slug}.pdf`);
    });
  }

  /* ---------- tudo junto ---------- */
  function renderAll() {
    semente();
    renderSim();
    renderTop();
    renderCtr();
    renderRep();
    renderCli();
  }
  window.APrender = renderAll;

  /* ---------- eventos ---------- */
  const go = () => {
    le();
    guarda();
    renderSim();
  };
  inp("apForm").addEventListener("input", (e) => {
    if (e.target.dataset.tx != null) {
      sim.tx[+e.target.dataset.tx] = num(e.target.value);
      guarda();
      renderSim();
      return;
    }
    go();
  });
  inp("apForm").addEventListener("change", (e) => {
    if (e.target.dataset.tx != null) return;
    go();
  });
  inp("apModo").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || b.dataset.m === sim.modo) return;
    modo(b.dataset.m, true);
    inp("apData").value = inp("apDataC").value = sim.data;
    guarda();
    renderSim();
  });
  inp("apSis").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    sim.sis = b.dataset.s;
    guarda();
    renderSim();
  });
  inp("apPre").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    sim.taxa = PRE[+b.dataset.p][1];
    inp("apTaxa").value = dec(sim.taxa);
    guarda();
    renderSim();
  });
  inp("apNx").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    sim.nc = +b.dataset.n;
    guarda();
    renderSim();
  });
  inp("apTxPad").addEventListener("click", () => {
    sim.tx = MKT.slice();
    drawTx();
    guarda();
    renderSim();
  });
  inp("apFechar").addEventListener("click", fechar);
  inp("apNovoCli").addEventListener("click", () => cliForm(null));
  inp("apCliF").addEventListener("input", renderCli);
  inp("apCli").addEventListener("click", (e) => {
    const b = e.target.closest("[data-cli]");
    b && cliForm(cliDe(b.dataset.cli));
  });
  inp("apCredor").addEventListener("click", credorForm);
  inp("apCtrF").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    ctFiltro = b.dataset.f;
    setSeg(inp("apCtrF"), "f", ctFiltro);
    renderCtr();
  });
  inp("apCtr").addEventListener(
    "toggle",
    (e) => {
      const el = e.target.closest && e.target.closest(".ap-ct");
      if (!el) return;
      el.open ? ctAbertos.add(el.dataset.id) : ctAbertos.delete(el.dataset.id);
      if (el.open) rolaProx();
    },
    true,
  );
  inp("apCtr").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.pay) pagar(b.dataset.pay, +b.dataset.n);
    else if (b.dataset.pdf) pdfContrato(b.dataset.pdf);
    else if (b.dataset.quit) quitar(b.dataset.quit);
    else if (b.dataset.ced) editarCt(b.dataset.ced);
    else if (b.dataset.amz) amortizar(b.dataset.amz);
  });
  // abrir um contrato na lista mostra ele no topo
  inp("apCtr").addEventListener("click", (e) => {
    const s = e.target.closest(".ap-ct > summary");
    if (!s) return;
    const id = s.parentElement.dataset.id;
    if (id === selK) return;
    selK = id;
    try {
      localStorage.setItem("fpsa_ap_sel", id);
    } catch {}
    renderTop();
    document.querySelectorAll("#apCtr .ap-ct").forEach((el) => el.classList.toggle("sel", el.dataset.id === id));
  });
  inp("apKsel").addEventListener("click", (e) => {
    const b = e.target.closest("[data-sel]");
    if (!b) return;
    selK = b.dataset.sel;
    try {
      localStorage.setItem("fpsa_ap_sel", selK);
    } catch {}
    renderTop();
    document.querySelectorAll("#apCtr .ap-ct").forEach((el) => el.classList.toggle("sel", el.dataset.id === selK));
  });
  inp("apRepAdd").addEventListener("click", repAdd);
  inp("apRepEd").addEventListener("click", () => repForm(false));
  inp("apRepNova").addEventListener("click", () => repForm(true));
  inp("apRepT2").addEventListener("click", (e) => {
    const b = e.target.closest("[data-rdel]");
    if (!b) return;
    const m = AP().repor.movs.find((x) => x.id === b.dataset.rdel);
    m &&
      F().mutate(`Aporte de ${brl(m.v)} removido da reposição`, (S) => {
        S.alenpay.repor.movs = S.alenpay.repor.movs.filter((x) => x.id !== m.id);
        S.alenpay.repor.fim = null;
      });
  });
  // seções recolhíveis (mesmo padrão das outras abas); a escolha fica salva no aparelho
  function sanfona(secId, btnId, boxId, chave, padrao, aoAbrir) {
    const b = inp(btnId),
      box = inp(boxId),
      sec = inp(secId),
      sh = sec.querySelector(".sh");
    sec.classList.add("acc");
    const abre = (o, salva = true) => {
      box.hidden = !o;
      b.firstChild ? (b.firstChild.textContent = o ? "Esconder" : "Mostrar") : (b.textContent = o ? "Esconder" : "Mostrar");
      b.setAttribute("aria-expanded", o);
      sec.classList.toggle("is-open", o);
      if (o && aoAbrir) requestAnimationFrame(aoAbrir);
      if (salva)
        try {
          localStorage.setItem(chave, o ? "1" : "0");
        } catch {}
    };
    b.onclick = () => abre(box.hidden);
    sh.addEventListener("click", (e) => {
      if (e.target.closest("button,a,input,select,label")) return;
      b.click();
    });
    let v = null;
    try {
      v = localStorage.getItem(chave);
    } catch {}
    abre(v == null ? padrao : v === "1", false);
  }
  sanfona("apSim", "tgApSim", "apSimBox", "fpsa_ap_sim_ab", false, () => gSim.redraw());
  sanfona("apCtrC", "tgApCtr", "apCtrBox", "fpsa_ap_ctr", true);
  inp("apGd").open = !!sim.gar;

  preenche();
  modo(sim.modo, false);
  renderSim();
  if (D()) renderAll();
})();
