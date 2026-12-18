  /* ---------- cartão ---------- */
  const CSEED = { hist: {}, itens: [] };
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
  const curK = () => today().slice(0, 7);
  const kLong = (k) => {
    const [y, m] = k.split("-");
    return MES[+m - 1] + " " + y;
  };
  const PCOL = [
    "#2f80ed",
    "#f2994a",
    "#27ae60",
    "#eb5757",
    "#9b51e0",
    "#f2c94c",
    "#56ccf2",
    "#bb6bd9",
    "#6fcf97",
    "#e0a96d",
    "#828282",
    "#ff8fb1",
  ];
  let pCor = {};
  const corP = (n) => {
    if (!(n in pCor)) pCor[n] = PCOL[Object.keys(pCor).length % PCOL.length];
    return pCor[n];
  };
  const itensMes = (k) => {
    const C = S.cartao,
      o = mDiff(C.ref, k);
    if (o < 0) return [];
    return C.itens
      .filter((i) => i.pa + o <= i.pn)
      .map((i) => ({ ...i, pAt: i.pa + o }));
  };
  const porPessoa = (k) => {
    const r = {};
    itensMes(k).forEach(
      (i) => (r[i.pessoa || "—"] = (r[i.pessoa || "—"] || 0) + (+i.valor || 0)),
    );
    return r;
  };
  const sumL = (a) => (a || []).reduce((s, x) => s + (+x.v || 0), 0);
  const r2 = (v) => Math.round(v * 100) / 100;
  function mesBox(k, mat) {
    const M = S.cartao.meses;
    if (M[k]) return M[k];
    let p = null;
    for (let i = 1; i <= 24 && !p; i++) {
      const pk = addM(k, -i);
      if (M[pk] && (M[pk].contas || M[pk].ded)) p = mesBox(pk);
    }
    const n = {
      total: 0,
      ded: ((p && p.ded) || [])
        .filter((d) => {
          const m = /^(\d+)\/(\d+)$/.exec(d.obs || "");
          return m && +m[1] < +m[2];
        })
        .map((d) => {
          const m = /^(\d+)\/(\d+)$/.exec(d.obs);
          return { id: uid(), n: d.n, v: d.v, obs: +m[1] + 1 + "/" + m[2] };
        }),
      max: p ? p.max : 0,
      contas: ((p && p.contas) || []).map((c) => ({
        id: uid(),
        n: c.n,
        v: c.v,
      })),
    };
    if (mat) M[k] = n;
    return n;
  }
  const patOf = (m) =>
    m.patrick != null && !(m.ded && m.ded.length) && !m.edit
      ? +m.patrick
      : r2((+m.total || 0) - sumL(m.ded));
  // valor que a Fatura Santander deve ter em Negócios: previsão pelo Máximo até o dia 05,
  // valor exato da linha Patrick a partir do dia 05 (regra em calculos.js · santAlvo)
  const santAlvo = (m, k) => (m ? FC.santAlvo(m, k, today(), patOf(m)) : null);
  function syncSant(s, k) {
    const m = s.cartao.meses[k] || mesBox(k),
      a = santAlvo(m, k);
    if (!a) return "";
    const v = a.v,
      [y, mm] = k.split("-").map(Number);
    let L = s.lanc.find(
      (l) =>
        /fatura santander/i.test(l.desc) &&
        l.tipo === "d" &&
        lancOcc(l, y, mm - 1),
    );
    if (!L && k < curK()) return "";
    if (!L) {
      L = {
        id: uid(),
        tipo: "d",
        desc: "Fatura Santander",
        valor: v,
        data: k + "-15",
        cat: "Cartão",
        rec: "unica",
        parcN: 0,
        inv: "",
        origem: "",
        pagos: {},
      };
      s.lanc.push(L);
      return "criada";
    }
    if (L.pagos && L.pagos[k] != null) return "já paga";
    if (L.rec === "unica") L.valor = v;
    else {
      L.ovr = L.ovr || {};
      if (Math.abs(v - +L.valor) < 0.005) delete L.ovr[k];
      else L.ovr[k] = v;
    }
    return "ok";
  }
  // mantém a Fatura Santander em Negócios em dia sozinha: mês passado (se ainda não pago),
  // mês atual e os próximos meses, que vão surgindo com o Máximo herdado do quadro anterior
  const SANT_MESES = 6;
  function autoSant() {
    if (!S || !S.cartao || !canWrite) return false;
    const antes = JSON.stringify(S.lanc),
      c = curK();
    for (let i = -1; i < SANT_MESES; i++) syncSant(S, addM(c, i));
    if (JSON.stringify(S.lanc) === antes) return false;
    occVer = null;
    return true;
  }
  function semearCartao() {
    S.cartao = { ref: curK(), itens: [], meses: {}, fech: {} };
  }
  function virarMes() {
    const C = S.cartao,
      cur = curK();
    if (C && !C.mbBase) C.mbBase = C.ref;
    if (!C || C.ref >= cur) return false;
    while (C.ref < cur) {
      const n = fecharCtMes(C);
      S.historico.unshift({
        t: Date.now(),
        txt: `Cartão: virou para ${kLabel(C.ref)}, ${n} compras encerradas saíram da tabela`,
      });
    }
    return true;
  }
  // fecha o mês aberto do cartão (C.ref) e passa para o seguinte; devolve quantas compras acabaram
  function fecharCtMes(C) {
    const its = itensMes(C.ref);
    C.fech[C.ref] = porPessoa(C.ref);
    C.hist = C.hist || {};
    if (!C.hist[C.ref])
      C.hist[C.ref] = its.map((i) => [
        i.pessoa || "",
        r2(+i.valor || 0),
        i.desc || "",
        i.pn > 1 ? i.pAt + "/" + i.pn : "Única",
        i.data || "",
      ]);
    // crédito que cobriu a fatura deste mês é consumido (não passa para o próximo)
    if (C.cred) {
      const tot = {},
        pg = {};
      its.forEach((i) => {
        const n = i.pessoa;
        tot[n] = (tot[n] || 0) + (+i.valor || 0);
        if (i.pg) pg[n] = (pg[n] || 0) + (+i.valor || 0);
      });
      Object.keys(C.cred).forEach((n) => {
        if (!(n in tot)) return;
        const r = r2(C.cred[n] - Math.max(0, tot[n] - (pg[n] || 0)));
        if (r > 0.005) C.cred[n] = r;
        else delete C.cred[n];
      });
    }
    const n0 = C.itens.length;
    C.itens = C.itens
      .filter((i) => i.pa < i.pn)
      .map((i) => ({ ...i, pa: i.pa + 1, pg: false }));
    if (C.mbBase === C.ref) C.mbBase = addM(C.ref, 1);
    C.ref = addM(C.ref, 1);
    return n0 - C.itens.length;
  }
  // situação de pagamento do mês aberto: quanto falta no total e por quantas pessoas
  function ctFalta() {
    const C = S.cartao,
      its = itensMes(C.ref),
      tot = {},
      pg = {};
    its.forEach((i) => {
      const n = i.pessoa;
      tot[n] = (tot[n] || 0) + (+i.valor || 0);
      if (i.pg) pg[n] = (pg[n] || 0) + (+i.valor || 0);
    });
    let falta = 0,
      pes = 0;
    Object.keys(tot).forEach((n) => {
      const f = tot[n] - (pg[n] || 0) - ((C.cred || {})[n] || 0);
      if (f > 0.005) {
        falta += f;
        pes++;
      }
    });
    return { n: its.length, falta: r2(falta), pes };
  }
  // tudo pago no mês aberto? fecha sozinho e vai para o próximo (Desfazer volta)
  function autoFecharCt() {
    if (!S || !S.cartao) return;
    const st = ctFalta();
    if (!st.n || st.falta > 0.005) return;
    const k = S.cartao.ref;
    ctOff = 0;
    mutate(
      `Cartão: tudo pago em ${kLong(k)} · mês fechado, agora em ${kLong(addM(k, 1))}`,
      (s) => fecharCtMes(s.cartao),
    );
  }
  const mbOpen = new Set(),
    alxOpen = new Set();
  document.addEventListener("click", (e) => {
    const x = e.target.closest(".alx");
    if (x) {
      const b = x.closest("[data-alx]"),
        id = b.dataset.alx,
        o = !alxOpen.has(id);
      o ? alxOpen.add(id) : alxOpen.delete(id);
      b.classList.toggle("open", o);
      x.textContent = o ? "Recolher" : "Ver todos";
      x.setAttribute("aria-expanded", o);
      return;
    }
    const h = e.target.closest(".mb.mini .mbt");
    if (h && !e.target.closest("input,button")) {
      const kk = h.closest(".mb").dataset.mk;
      mbOpen.has(kk) ? mbOpen.delete(kk) : mbOpen.add(kk);
      S && renderCart();
    }
  });
  document.addEventListener("keydown", (e) => {
    const h = e.target;
    if (
      (e.key === "Enter" || e.key === " ") &&
      h.classList &&
      h.classList.contains("mbt")
    ) {
      e.preventDefault();
      const kk = h.closest(".mb").dataset.mk;
      mbOpen.has(kk) ? mbOpen.delete(kk) : mbOpen.add(kk);
      S && renderCart();
      setTimeout(() => {
        const n = document.querySelector(`.mb[data-mk="${kk}"] .mbt`);
        n && n.focus();
      }, 0);
    }
  });
  const lojaN = (s) => {
    s = String(s || "");
    const L = s.replace(/[^A-Za-zÀ-ÿ]/g, "");
    if (L.length < 3 || L !== L.toUpperCase()) return s;
    return s
      .toLowerCase()
      .replace(/(^|[\s/(\-.*&])([a-zà-ÿ])/g, (m, a, b) => a + b.toUpperCase())
      .replace(/\b(De|Da|Do|Das|Dos|E)\b/g, (w) => w.toLowerCase())
      .replace(/^(.)/, (c) => c.toUpperCase());
  };
  const milK = (v) =>
    v >= 1000
      ? (v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) +
        " mil"
      : String(Math.round(v));
  let mbOff = 0,
    gaModo = "mes",
    gaAno = "",
    ctFoco = null,
    ctOff = 0,
    ctSitV = "",
    ctAll = false;
  function renderCart() {
    if (!S.cartao) return;
    const C = S.cartao,
      k = addM(C.ref, ctOff),
      fut = ctOff > 0,
      q = ($("#fCt").value || "").toLowerCase().trim();
    const its = itensMes(k).sort((a, b) => a.data.localeCompare(b.data));
    const pes = $("#ctPes").value,
      car = "",
      sit = ctSitV;
    const nP = [
        ...new Set(C.itens.map((i) => i.pessoa).filter(Boolean)),
      ].sort(),
      nC = [...new Set(C.itens.map((i) => i.cartao).filter(Boolean))].sort();
    $("#ctPes").innerHTML =
      '<option value="">Todas as pessoas</option>' +
      nP
        .map((n) => `<option ${n === pes ? "selected" : ""}>${esc(n)}</option>`)
        .join("");
    const vis = its.filter(
      (i) =>
        (!q ||
          (i.desc + " " + i.pessoa + " " + i.cartao)
            .toLowerCase()
            .includes(q)) &&
        (!pes || i.pessoa === pes) &&
        (!car || i.cartao === car) &&
        (!sit ||
          (sit === "sai"
            ? i.pAt >= i.pn
            : sit === "fica"
              ? i.pAt < i.pn
              : sit === "pg"
                ? i.pg && !fut
                : !i.pg || fut)),
    );
    const filt = !!(q || pes || car || sit);
    $("#ctLimpa").hidden = !filt;
    $("#ctT").textContent = "Cartão";
    $("#ctMes").textContent = kLong(k);
    $("#ctPrev").disabled = ctOff <= 0;
    $("#ctHoje").hidden = ctOff === 0;
    {
      const st = ctFalta(),
        b = $("#bFechaCt");
      b.textContent = "Fechar " + MES[+C.ref.slice(5) - 1].toLowerCase();
      b.title =
        st.falta > 0.005
          ? `Fechar ${kLong(C.ref)} e passar para ${kLong(addM(C.ref, 1))} · ainda faltam ${brl(st.falta)}`
          : `Fechar ${kLong(C.ref)} e passar para ${kLong(addM(C.ref, 1))} · tudo pago`;
    }
    const tot = its.reduce((s, i) => s + (+i.valor || 0), 0),
      pg = its.filter((i) => i.pg).reduce((s, i) => s + (+i.valor || 0), 0),
      sai = its.filter((i) => i.pAt >= i.pn);
    $("#ctSub").textContent =
      `${its.length} compras · ${brl(tot)} no mês` +
      (fut ? " (previsão)" : ` · ${brl(pg)} já pago`) +
      ` · ${sai.length} saem depois de ${MES[+k.slice(5) - 1].toLowerCase()} (${brl(sai.reduce((s, i) => s + (+i.valor || 0), 0))})`;
    $("#ctAviso").innerHTML = fut
      ? `<div class="alert h" style="margin-top:0">Previsão de <b>${kLong(k)}</b>: é assim que a tabela vai ficar quando o mês virar. As marcadas como <span class="chip late" style="margin:0">última</span> saem no mês seguinte. Editar uma compra aqui muda a compra de verdade.</div>`
      : "";
    const lmt = !filt && !ctAll && vis.length > 9 ? 9 : vis.length;
    $("#tCt").innerHTML =
      vis
        .slice(0, lmt)
        .map(
          (i) =>
            `<tr data-a="ctEd" data-id="${esc(i.id)}" title="Toque para editar"><td data-l="Data">${fdate(i.data).slice(0, 5)}</td><td data-l="Descrição" class="nm ds" title="${esc(i.desc)}">${esc(lojaN(i.desc))}${i.cat ? `<span class="catc">${esc(i.cat)}</span>` : ""}</td><td data-l="Parcela">${i.pn > 1 ? i.pAt + "/" + i.pn : "Única"}${i.pn > 1 && i.pAt >= i.pn ? '<span class="chip late">última</span>' : ""}</td><td data-l="Valor" class="n">${brl(i.valor)}</td><td data-l="Pessoa" data-a="ctPes" data-p="${esc(i.pessoa)}" title="${pes === i.pessoa ? "Tirar filtro" : "Ver só as compras de " + esc(i.pessoa)}"><span class="pchip ${pes === i.pessoa ? "on" : ""}" style="--c:${corP(i.pessoa)}">${esc(i.pessoa || "—")}${pes === i.pessoa ? " ×" : ""}</span></td><td data-l="PG">${fut ? '<span class="note">—</span>' : `<button class="pgb ${i.pg ? "on" : ""}" data-a="ctPg" data-id="${esc(i.id)}" title="${i.pg ? "Pago" : "Marcar como pago"}">${i.pg ? "✓" : "○"}</button>`}</td></tr>`,
        )
        .join("") +
        (vis.length > 9 && !filt
          ? `<tr class="ctmais"><td colspan="6"><button data-a="ctMais">${ctAll ? "Mostrar menos ▴" : "Mostrar todas as " + vis.length + " compras ▾"}</button></td></tr>`
          : "") ||
      `<tr><td colspan="6" class="empty">${filt ? "Nenhuma compra com esse filtro neste mês." : vazio("Nenhuma compra neste mês.", "#bCompra", "+ Compra")}</td></tr>`;
    $("#fCtT").innerHTML =
      `<tr><td colspan="3">Soma${filt ? " (filtro)" : ""} · ${vis.length} compras</td><td class="n">${brl(vis.reduce((s, i) => s + (+i.valor || 0), 0))}</td><td colspan="2"></td></tr>`;
    // por pessoa no mês
    const pp = porPessoa(k),
      ps = Object.entries(pp).sort((a, b) => b[1] - a[1]),
      mx = ps[0]?.[1] || 1;
    const pgP = {},
      cred = (!fut && C.cred) || {};
    its.forEach((i) => {
      if (i.pg) pgP[i.pessoa] = (pgP[i.pessoa] || 0) + (+i.valor || 0);
    });
    Object.keys(pp).forEach((n) => {
      if (cred[n]) pgP[n] = Math.min(pp[n], (pgP[n] || 0) + cred[n]);
    });
    $("#ppCtT").textContent =
      "Quanto cada um deve em " + MES[+k.slice(5) - 1].toLowerCase();
    $("#ppCt").innerHTML =
      ps
        .map(([n, v]) => {
          const pg = pgP[n] || 0,
            ok = pg >= v - 0.005,
            falta = v - pg;
          return `<div class="r r4" data-a="ctPes" data-p="${esc(n)}" style="cursor:pointer;${pes && pes !== n ? "opacity:.4" : ""}" title="${esc(n)}: ${brl(v)}${pg ? " · pago " + brl(pg) : ""}"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(n)}</span><div class="t" style="display:flex"><div style="width:${(pg / mx) * 100}%;background:${corP(n)};opacity:.3;border-radius:0"></div><div style="width:${(Math.max(0, falta) / mx) * 100}%;background:${corP(n)}"></div></div><span class="num">${ok ? brl(v) : pg > 0.005 ? '<small class="note" style="display:block;font-size:11px;line-height:1">falta</small>' + brl(falta) : brl(v)}</span>${fut ? "<span></span>" : `<button class="pgb ${ok ? "on" : ""}" data-a="ctPgAll" data-p="${esc(n)}" title="${ok ? esc(n) + " pagou tudo" : "Registrar pagamento de " + esc(n)}">${ok ? "✓" : pg > 0.005 ? "◐" : "○"}</button>`}</div>`;
        })
        .join("") +
        (ps.length
          ? `<div class="r r4" style="font-weight:600"><span>Total</span><span></span><span class="num">${brl(tot)}</span><span></span></div>`
          : "") || '<p class="empty">Sem compras neste mês.</p>';
    // indicadores do cartão no topo: fatura, quanto os outros devem e a próxima
    if ($("#ctKpi")) {
      const ehPat = (n) => /^patrick\b/i.test(String(n || "").trim()),
        outros = ps.filter(([n]) => !ehPat(n)),
        devem = outros.reduce(
          (a, [n, v]) => a + Math.max(0, v - (pgP[n] || 0)),
          0,
        ),
        nDev = outros.filter(([n, v]) => v - (pgP[n] || 0) > 0.005).length,
        kn = addM(k, 1),
        prox = Object.values(porPessoa(kn)).reduce((a, b) => a + b, 0),
        dfp = prox - tot,
        mes = (kk) => MES[+kk.slice(5) - 1].toLowerCase();
      $("#ctKpi").innerHTML =
        `<div><span>Fatura de ${mes(k)}${fut ? " (previsão)" : ""}</span><b>${brl(tot)}</b><small>${its.length} compra${its.length === 1 ? "" : "s"}${fut ? "" : " · " + brl(pg) + " já pago"}</small></div>` +
        `<div class="${devem > 0.005 ? "warn" : ""}"><span>Outros ainda devem</span><b>${brl(devem)}</b><small>${devem > 0.005 ? nDev + " pessoa" + (nDev > 1 ? "s" : "") + " com saldo em aberto" : "ninguém deve nada"}</small></div>` +
        `<div><span>Próxima fatura · ${mes(kn)}</span><b>${brl(prox)}</b><small>${Math.abs(dfp) < 0.005 ? "igual a esta" : `<span class="${dfp < 0 ? "pos" : "negt"}">${dfp > 0 ? "+" : "−"}${brl(Math.abs(dfp))}</span> pelas parcelas que faltam`}</small></div>`;
    }
    // projeção
    const ks = [0, 1, 2, 3, 4, 5].map((n) => addM(k, n)),
      pm = ks.map(porPessoa),
      nomes = [...new Set(pm.flatMap((o) => Object.keys(o)))].sort(
        (a, b) => (pm[0][b] || 0) - (pm[0][a] || 0),
      ),
      tt = pm.map((o) => Object.values(o).reduce((a, b) => a + b, 0)),
      mxt = Math.max(1, ...tt);
    $("#prjCt").innerHTML = ks
      .map(
        (kk, i) =>
          `<div class="c"><b title="${brl(tt[i])}">${milK(tt[i])}</b><div class="stk" style="height:${(tt[i] / mxt) * 130}px">${nomes
            .filter((n) => pm[i][n])
            .map(
              (n) =>
                `<div title="${esc(n)} · ${kLabel(kk)}: ${brl(pm[i][n])}" style="height:${(pm[i][n] / tt[i]) * 100}%;background:${corP(n)}"></div>`,
            )
            .join(
              "",
            )}</div><span>${MES[+kk.slice(5) - 1].slice(0, 3)}${i === 0 || kk.endsWith("-01") ? `<small>${kk.slice(0, 4)}</small>` : ""}</span></div>`,
      )
      .join("");
    $("#prjLeg").innerHTML = nomes
      .map((n) => `<span><i style="background:${corP(n)}"></i>${esc(n)}</span>`)
      .join("");
    $("#pvCt").innerHTML =
      `<thead><tr><th>Pessoa</th>${ks.map((kk) => `<th class="n">${kLabel(kk)}</th>`).join("")}</tr></thead><tbody>${nomes.map((n) => `<tr><td class="nm">${esc(n)}</td>${pm.map((o) => `<td class="n">${o[n] ? brl(o[n]) : "—"}</td>`).join("")}</tr>`).join("")}</tbody><tfoot><tr><td>Total</td>${tt.map((v) => `<td class="n">${brl(v)}</td>`).join("")}</tr></tfoot>`;
    // caixas dos 4 meses (a partir do mês atual)
    const ae = document.activeElement,
      foco = ae && ae.dataset && ae.dataset.f;
    const mv = (v) =>
      v || v === 0 ? String(r2(+v).toFixed(2)).replace(".", ",") : "";
    const base = C.mbBase || curK();
    $("#mbRange").textContent =
      kLabel(addM(base, mbOff)) + " – " + kLabel(addM(base, mbOff + 3));
    $("#mbHoje").hidden = mbOff === 0;
    $("#mbox").innerHTML = [0, 1, 2, 3]
      .map((n) => {
        const kk = addM(base, n + mbOff),
          m = mesBox(kk),
          pat = patOf(m),
          ct = sumL(m.contas),
          rest = r2((+m.max || 0) - pat - ct),
          f = (t, id) => `data-f="${kk}|${t}|${id || ""}"`;
        const L = S.lanc.find(
            (l) =>
              /fatura santander/i.test(l.desc) &&
              l.tipo === "d" &&
              lancOcc(l, +kk.slice(0, 4), +kk.slice(5) - 1),
          ),
          oc = L && lancOcc(L, +kk.slice(0, 4), +kk.slice(5) - 1),
          al = santAlvo(m, kk),
          regra = !al
            ? ""
            : al.modo === "previsao"
              ? ` · previsão pelo máximo, exato em ${al.dia.slice(8)}/${al.dia.slice(5, 7)}`
              : " · valor exato do Patrick";
        const syn =
          !oc && kk < curK()
            ? ""
            : !al
              ? "Preencha o Total ou o Máximo para lançar em Negócios"
              : !oc
                ? "Ainda não está em Negócios"
                : oc.pago
                  ? `Negócios: ${brl(oc.valor)} · já pago`
                  : Math.abs(oc.valor - al.v) < 0.005
                    ? `Negócios: ${brl(oc.valor)} ✓${regra}`
                    : `Negócios: ${brl(oc.valor)} · diferente${regra}`;
        const op = n === 0 || mbOpen.has(kk);
        return `<div class="mb ${n === 0 ? "cur" : "mini"} ${op ? "open" : ""}" data-mk="${kk}"><h4 ${n === 0 ? "" : `class="mbt" role="button" tabindex="0" aria-expanded="${op}" title="${op ? "Recolher" : "Abrir"} ${kLong(kk)}"`}>${kLong(kk)}<small>${kk === base ? "mês aberto" : kk < base ? "fechado" : op ? "▴" : "▾"}</small></h4>
    <div class="mr"><span class="lb">Total</span><input class="v" inputmode="decimal" ${f("total")} value="${mv(m.total)}" placeholder="0,00"><span></span></div>
    <div class="mr pat"><span class="lb" title="Santander · vai para Negócios">Patrick</span><b class="v">${+m.total || m.patrick != null ? brl(pat) : "—"}</b><span></span></div>
    ${(m.ded || []).map((d) => `<div class="mr w"><input ${f("dn", d.id)} value="${esc(d.n)}"><input class="v" inputmode="decimal" ${f("dv", d.id)} value="${mv(d.v)}"><input ${f("do", d.id)} value="${esc(d.obs || "")}" placeholder="obs" title="Anotação (ex.: 3/10 avança sozinho no mês seguinte)"><button class="x" data-a="ctDel" data-k="${kk}" data-t="ded" data-id="${d.id}" title="Remover linha">×</button></div>`).join("")}
    <button class="addl" data-a="ctAdd" data-k="${kk}" data-t="ded">+ linha</button>
    <div class="mr max"><span class="lb" title="Máximo de gasto">Máximo</span><input class="v" inputmode="decimal" ${f("max")} value="${mv(m.max || "")}" placeholder="0,00"><span></span></div>
    ${(m.contas || []).map((c) => `<div class="mr cta"><input ${f("cn", c.id)} value="${esc(c.n)}"><input class="v" inputmode="decimal" ${f("cv", c.id)} value="${mv(c.v)}"><button class="x" data-a="ctDel" data-k="${kk}" data-t="contas" data-id="${c.id}" title="Remover conta">×</button></div>`).join("")}
    <button class="addl" data-a="ctAdd" data-k="${kk}" data-t="contas">+ conta</button>
    <div class="mr rest ${+m.max && rest < 0 ? "neg" : ""}"><span class="lb">Restante</span><b class="v">${+m.max ? brl(rest) : "—"}</b><span></span></div>
    ${
      +m.max && (+m.total || m.patrick != null)
        ? (() => {
            const us = pat + ct,
              pc = (us / m.max) * 100;
            return `<div class="uso" title="Patrick + contas = ${brl(us)} de ${brl(m.max)}"><div class="tr"><div class="${pc > 90 ? "over" : pc > 70 ? "alto" : "okc"}" style="width:${Math.min(100, pc)}%"></div></div><span><span>${Math.round(pc)}% do máximo</span><span>${brl(us)} de ${brl(m.max).replace(/,00$/, "")}</span></span></div>`;
          })()
        : ""
    }
    <div class="sync">${syn}</div>${kk === base ? `<button class="fechar" data-a="ctFechar" data-k="${kk}">✓ Fechar ${MES[+kk.slice(5) - 1].toLowerCase()}</button>` : ""}</div>`;
      })
      .join("");
    $("#mbAviso").innerHTML =
      base < curK()
        ? `<div class="alert h" style="margin:0 0 12px">${kLong(base)} ainda está aberto. Quando terminar de conferir, toque em <b>Fechar ${MES[+base.slice(5) - 1].toLowerCase()}</b> no quadro dele.</div>`
        : "";
    if (foco) {
      const el = document.querySelector(`[data-f="${foco}"]`);
      if (el) {
        el.focus();
        try {
          el.select();
        } catch {}
      }
    }
    // gastos por ano
    const M = C.meses,
      lim = addM(curK(), 3),
      kAll = Object.keys(M)
        .filter((x) => x <= lim && (+M[x].total || M[x].patrick != null))
        .sort(),
      anos = [...new Set(kAll.map((x) => x.slice(0, 4)))].reverse();
    if (!gaAno || !anos.includes(gaAno))
      gaAno = anos.find((a) => a <= curK().slice(0, 4)) || anos[0] || "";
    const byY = {},
      nY = {};
    kAll
      .filter((x) => x <= curK())
      .forEach((x) => {
        const y = x.slice(0, 4);
        byY[y] = (byY[y] || 0) + patOf(M[x]);
        nY[y] = (nY[y] || 0) + 1;
      });
    $("#gaAnos").hidden = gaModo !== "mes";
    $("#gaAnos").innerHTML = anos
      .map(
        (a) =>
          `<button data-g="${a}" class="${a === gaAno ? "on" : ""}">${a}</button>`,
      )
      .join("");
    const lst =
        gaModo === "ano"
          ? anos.filter((a) => byY[a])
          : kAll.filter((x) => x.startsWith(gaAno)),
      val = (x) => (gaModo === "ano" ? byY[x] : patOf(M[x])),
      mg = Math.max(1, ...lst.map(val));
    $("#gaSub").textContent = kAll.length
      ? `Valor Patrick (Santander) de cada mês · desde ${kLabel(kAll[0])}`
      : "Valor Patrick (Santander) de cada mês";
    $("#ga").innerHTML =
      (gaModo === "mes" && lst.length
        ? `<div class="r" style="font-weight:600"><span>Total ${gaAno}</span><span class="note">${nY[gaAno] || 0} meses · média ${brl((byY[gaAno] || 0) / (nY[gaAno] || 1))}/mês</span><span class="num">${brl(byY[gaAno] || 0)}</span></div>`
        : "") +
        lst
          .map((x) => {
            const pv = gaModo === "mes" && x > curK(),
              mxx = gaModo === "mes" && +M[x].max;
            return `<div class="r" title="${pv ? "previsão" : ""}${mxx ? " · máximo " + brl(M[x].max) : ""}"><span>${gaModo === "ano" ? x + ` <small class="note">${nY[x]} m</small>` : kLabel(x) + (pv ? ' <small class="note">prev.</small>' : "")}</span><div class="t"><div class="${pv ? "prev" : ""}" style="width:${(val(x) / mg) * 100}%;background:var(--acc)"></div></div><span class="num">${brl(val(x))}${gaModo === "ano" ? `<small style="display:block;color:var(--mute);font-size:11px">média ${brl(byY[x] / nY[x])}</small>` : ""}</span></div>`;
          })
          .join("") || '<p class="empty">Sem dados ainda.</p>';
    renderUc();
  }
  function gaOpen(o) {
    $("#gaBox").hidden = !o;
    $("#tgGa").textContent = o ? "Esconder" : "Mostrar";
    $("#tgGa").setAttribute("aria-expanded", o);
    try {
      localStorage.setItem("fpsa_ga", o ? "1" : "0");
    } catch {}
  }
  $("#tgGa").onclick = () => gaOpen($("#gaBox").hidden);
  try {
    gaOpen(localStorage.getItem("fpsa_ga") === "1");
  } catch {
    gaOpen(false);
  }
  /* ---------- uso do cartão por pessoa (histórico + nomes unificados) ---------- */
  const ALIAS_C = {
    elane: "Elaine",
    pessoal: "Patrick",
    pa: "Patrick",
    "patrick jp vini": "Patrick",
    scoor: "Socorro",
    "6 (ang)": "Angélica",
    ang: "Angélica",
    angelica: "Angélica",
    "d.vera": "Vera",
    "d. vera": "Vera",
    "dona vera": "Vera",
    "vera abc": "Vera",
    tay: "Tayna",
    joao: "João",
    "sr. bruno": "Bruno",
    "sr bruno": "Bruno",
    juros: "Encargos do cartão",
  };
  const SUG_C = [
    ["Maria Helena", "Helena"],
    ["Maria", "Maria Helena"],
    ["Maria", "Maria João"],
    ["Menina ABC", "Vera"],
    ["Extra", "Patrick"],
  ];
  const PROP_C = (n) => ["patrick", "encargos do cartao"].includes(kNome(n));
  function limpaC(s) {
    s = String(s || "")
      .replace(/\(\s*n[aã]o\s+mandar\s*\)/i, "")
      .replace(/\s+ok$/i, "")
      .replace(/\s+/g, " ")
      .trim();
    if (s.length > 3 && s === s.toUpperCase() && /[A-Z]/.test(s))
      s = s
        .toLowerCase()
        .replace(/(^|[\s/(])(\S)/g, (m, a, b) => a + b.toUpperCase());
    return s || "Sem nome";
  }
  function nomeC1(raw) {
    const o = S.aliasCartao || {};
    let n = o[kNome(raw)] || limpaC(raw);
    n = ALIAS_C[kNome(n)] || n;
    for (
      let i = 0;
      i < 4 && o[kNome(n)] && kNome(o[kNome(n)]) !== kNome(n);
      i++
    )
      n = o[kNome(n)];
    return n;
  }
  // "Rejane/Elaine" → metade para cada · "53,33 Ang/ Socorro 113,20/ 60 Vera" → pelos valores escritos
  function partesC(raw, v) {
    const o = S.aliasCartao || {},
      r = String(raw || "").trim();
    if (o[kNome(r)] || o[kNome(limpaC(r))]) return [[nomeC1(r), v]];
    const ps = limpaC(r)
      .split(/\s*\/\s*|\s+e\s+/i)
      .map((x) => x.trim())
      .filter(Boolean);
    if (ps.length < 2) return [[nomeC1(r), v]];
    const it = ps.map((p) => {
        const m = p.match(/\d+(?:[.,]\d+)?/);
        return {
          n: nomeC1(
            p
              .replace(/\d+(?:[.,]\d+)?/, "")
              .replace(/\s+ok$/i, "")
              .trim(),
          ),
          a: m ? num(m[0]) : 0,
        };
      }),
      sa = it.reduce((s, x) => s + x.a, 0);
    if (it.every((x) => x.a > 0) && sa > 0)
      return it.map((x) => [x.n, (v * x.a) / sa]);
    return it.map((x) => [x.n, v / it.length]);
  }
  let ucCache = null,
    ucVer = null,
    ucVerT = 0;
  function ucData() {
    if (ucVer === S && ucVerT === S.atualizado && ucCache) return ucCache;
    const C = S.cartao || {},
      H = C.hist || {},
      F = C.fech || {},
      lim = curK(),
      base = [];
    Object.entries(H).forEach(([k, l]) => {
      if (k <= lim && k !== C.ref)
        (l || []).forEach((x) =>
          base.push({
            raw: x[0] || "",
            k,
            v: +x[1] || 0,
            ds: x[2] || "",
            pc: x[3] || "",
            dt: x[4] || "",
          }),
        );
    });
    Object.entries(F).forEach(([k, o]) => {
      if (k <= lim && k !== C.ref && !H[k])
        Object.entries(o || {}).forEach(([p, v]) =>
          base.push({
            raw: p,
            k,
            v: +v || 0,
            ds: "(total do mês)",
            pc: "",
            dt: "",
          }),
        );
    });
    if (C.ref && C.ref <= lim)
      itensMes(C.ref).forEach((i) =>
        base.push({
          raw: i.pessoa || "",
          k: C.ref,
          v: +i.valor || 0,
          ds: i.desc || "",
          pc: i.pn > 1 ? i.pAt + "/" + i.pn : "Única",
          dt: i.data || "",
        }),
      );
    const R = [],
      cnt = {};
    base.forEach((b) => {
      const pt = partesC(b.raw, b.v);
      pt.forEach(([c, v]) => {
        R.push({ ...b, c, v, sh: pt.length > 1 });
        const kk = kNome(c);
        (cnt[kk] = cnt[kk] || {})[c] = (cnt[kk][c] || 0) + 1;
      });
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
    ucVer = S;
    ucVerT = S.atualizado;
    return (ucCache = {
      R,
      vars,
      meses,
      anos,
      nomes: Object.keys(vars).sort((a, b) => a.localeCompare(b, "pt-BR")),
    });
  }
  let ucModo = "ano",
    ucAno = "",
    ucMes = "",
    ucSel = "",
    ucTudo = false,
    ucPat = false,
    ucColD = null;
  function renderUc() {
    if (!S || !S.cartao) return;
    const D = ucData(),
      hoje = curK(),
      anoH = hoje.slice(0, 4),
      okP = (r) => ucPat || !PROP_C(r.n),
      R = D.R.filter(okP);
    const la = somaPor(R, (r) => r.k.startsWith(anoH))[0],
      lt = somaPor(R, () => true)[0];
    $("#ucSub").textContent = R.length
      ? `Quem mais usou em ${anoH}: ${la ? la[0] + " (" + brl(la[1]) + ")" : "ninguém ainda"} · desde ${kLabel(D.meses[0])}: ${lt ? lt[0] + " (" + brl(lt[1]) + ")" : "—"}`
      : "Quanto cada pessoa usou do cartão ao longo do tempo";
    if ($("#ucBox").hidden) return;
    if (!ucAno || !D.anos.includes(ucAno))
      ucAno = D.anos.includes(anoH) ? anoH : D.anos[D.anos.length - 1] || anoH;
    if (!ucMes)
      ucMes = D.meses.includes(hoje)
        ? hoje
        : D.meses[D.meses.length - 1] || hoje;
    $("#ucAnos").style.display = ucModo === "ano" ? "" : "none";
    $("#ucMesNav").style.display = ucModo === "mes" ? "" : "none";
    $("#ucAnos").innerHTML = D.anos
      .map(
        (a) =>
          `<button data-uca="${a}" class="${a === ucAno ? "on" : ""}">${a}</button>`,
      )
      .join("");
    $("#ucMesT").textContent = kLabel(ucMes);
    [...$("#segUc").children].forEach((b) =>
      b.classList.toggle("on", b.dataset.m === ucModo),
    );
    [...$("#ucPat").children].forEach((b) =>
      b.classList.toggle("on", b.dataset.p === (ucPat ? "1" : "0")),
    );
    const inP =
      ucModo === "mes"
        ? (r) => r.k === ucMes
        : ucModo === "ano"
          ? (r) => r.k.startsWith(ucAno)
          : () => true;
    const rank = somaPor(R, inP),
      tot = rank.reduce((a, x) => a + x[1], 0),
      nPg = R.filter(inP).length;
    const prevF =
      ucModo === "mes"
        ? (() => {
            const p = addM(ucMes, -1);
            return (r) => r.k === p;
          })()
        : ucModo === "ano"
          ? (r) => r.k.startsWith(String(+ucAno - 1))
          : null;
    const prevTot = prevF ? R.filter(prevF).reduce((a, r) => a + r.v, 0) : 0,
      top3 = rank.slice(0, 3).reduce((a, x) => a + x[1], 0),
      delta = prevF && prevTot ? (tot - prevTot) / prevTot : null;
    const patV = D.R.filter((r) => inP(r) && PROP_C(r.n)).reduce(
        (a, r) => a + r.v,
        0,
      ),
      nM = new Set(R.filter(inP).map((r) => r.k)).size;
    $("#ucKpi").innerHTML =
      `<div><span>Quem mais usou</span><b>${rank[0] ? esc(rank[0][0]) : "—"}</b><small>${rank[0] ? brl(rank[0][1]) + " · " + pctf(rank[0][1], tot) + " do total" : "ninguém usou no período"}</small></div>` +
      `<div><span>${ucPat ? "Total no cartão" : "Total usado por outros"}</span><b>${brl(tot)}</b><small>${nPg} parcela${nPg === 1 ? "" : "s"} na fatura${delta !== null ? ` · ${delta >= 0 ? "▲" : "▼"} ${pctf(Math.abs(delta) * prevTot, prevTot)} vs ${ucModo === "mes" ? "mês" : "ano"} anterior` : ""}</small></div>` +
      `<div><span>2º lugar</span><b>${rank[1] ? esc(rank[1][0]) : "—"}</b><small>${rank[1] ? brl(rank[1][1]) + " · " + pctf(rank[1][1], tot) : ""}</small></div>` +
      `<div><span>Pessoas que usaram</span><b>${rank.length}</b><small>${rank.length > 3 ? "top 3 = " + pctf(top3, tot) + " do total" : ""}</small></div>` +
      `<div><span>Média por mês</span><b>${brl(tot / Math.max(1, nM))}</b><small>${nM} ${nM === 1 ? "mês" : "meses"} com uso${ucPat && patV ? " · Patrick " + brl(patV) : ""}</small></div>`;
    const N = ucTudo ? rank.length : Math.min(10, rank.length),
      mx = rank[0] ? rank[0][1] : 1,
      resto = rank.slice(N),
      rv = resto.reduce((a, x) => a + x[1], 0);
    $("#ucRankSub").textContent = rank.length
      ? `${rank.length} pessoas · toque num nome para ver o histórico`
      : "";
    $("#ucBars").innerHTML =
      rank
        .slice(0, N)
        .map(
          ([n, v], i) =>
            `<button class="rkr ${n === ucSel ? "sel" : ""}" data-ucn="${esc(n)}" aria-label="${esc(n)}: ${esc(brl(v))}"><span class="n">${i + 1}</span><span class="nm">${esc(n)}</span><span class="t"><div style="width:${(v / mx) * 100}%"></div></span><span class="v">${brl(v)}<small>${pctf(v, tot)}</small></span></button>`,
        )
        .join("") +
        (resto.length
          ? `<button class="rkr out" data-ucall="1"><span class="n">+</span><span class="nm">Outras ${resto.length}</span><span class="t"><div style="width:${(rv / mx) * 100}%"></div></span><span class="v">${brl(rv)}<small>ver todas</small></span></button>`
          : ucTudo && rank.length > 10
            ? `<button class="rkr out" data-ucall="0"><span class="n"></span><span class="nm">Mostrar só top 10</span><span></span><span></span></button>`
            : "") ||
      '<p class="empty">Ninguém usou o cartão neste período.</p>';
    const yr = ucModo === "mes" ? ucMes.slice(0, 4) : ucAno,
      cols =
        ucModo === "tudo"
          ? D.anos
          : Array.from({ length: 12 }, (_, i) => yr + "-" + pad(i + 1)).filter(
              (k) => k <= hoje && k >= (D.meses[0] || ""),
            );
    const inC = (c) =>
      ucModo === "tudo" ? (r) => r.k.startsWith(c) : (r) => r.k === c;
    const top5 = somaPor(
      R,
      ucModo === "tudo" ? () => true : (r) => r.k.startsWith(yr),
    )
      .slice(0, 5)
      .map((x) => x[0]);
    const ser = [
      ...top5.map((n, i) => ({ n, c: `var(--rk${i + 1})` })),
      { n: "Outros", c: "var(--rk0)" },
    ];
    const colD = cols.map((c) => {
      const rr = R.filter(inC(c)),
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
    $("#ucColT").innerHTML =
      (ucModo === "tudo" ? "Ano a ano" : "Mês a mês · " + yr) +
      "<small>toque numa coluna para abrir o período</small>";
    $("#ucCols").innerHTML =
      colD
        .map(
          (x, ci) =>
            `<button class="c ${ucModo === "mes" && x.c === ucMes ? "sel" : ""}" data-ucc="${x.c}" data-uci="${ci}" aria-label="${esc(ucModo === "tudo" ? x.c : kLabel(x.c))}: ${esc(brl(x.t))}"><span>${x.t ? (x.t >= 1000 ? Math.round(x.t / 1000) + "k" : Math.round(x.t)) : ""}</span><div class="stk" style="height:${(x.t / cm) * 80}%">${x.o.map((v, i) => (v > 0 ? `<div style="flex:${v};background:${ser[i].c}"></div>` : "")).join("")}</div><span>${ucModo === "tudo" ? x.c : MES[+x.c.slice(5) - 1].slice(0, 3)}</span></button>`,
        )
        .join("") || '<p class="empty">Sem dados.</p>';
    $("#ucLeg").innerHTML = ser
      .map((s) => `<span><i style="background:${s.c}"></i>${esc(s.n)}</span>`)
      .join("");
    ucColD = { colD, ser };
    // histórico da pessoa
    if (ucSel && D.vars[ucSel]) {
      const rr = D.R.filter((r) => r.n === ucSel),
        tt = rr.reduce((a, r) => a + r.v, 0),
        byM = {};
      rr.forEach((r) => (byM[r.k] = (byM[r.k] || 0) + r.v));
      const mk = Object.keys(byM).sort(),
        ms = D.meses.filter((k) => k >= (mk[0] || "")),
        mm = Math.max(1, ...Object.values(byM)),
        ult = mk[mk.length - 1],
        pos =
          somaPor(D.R.filter(okP), () => true).findIndex(
            (x) => x[0] === ucSel,
          ) + 1;
      const byY = {};
      rr.forEach((r) => {
        const y = r.k.slice(0, 4);
        byY[y] = (byY[y] || 0) + r.v;
      });
      const pico = mk.reduce((a, k) => (byM[k] > (byM[a] || 0) ? k : a), "");
      const vs = [...D.vars[ucSel]].filter((v) => v !== ucSel),
        nS = rr.filter((r) => r.sh).length;
      const fut = S.cartao.itens
          .filter((i) =>
            partesC(i.pessoa, 1).some(([c]) => kNome(c) === kNome(ucSel)),
          )
          .map((i) => {
            const f = (partesC(i.pessoa, 1).find(
              ([c]) => kNome(c) === kNome(ucSel),
            ) || [0, 1])[1];
            return {
              v: (+i.valor || 0) * f * Math.max(0, i.pn - i.pa),
              fim: addM(S.cartao.ref, Math.max(0, i.pn - i.pa)),
            };
          })
          .filter((x) => x.v > 0.005),
        fv = fut.reduce((a, x) => a + x.v, 0),
        ff = fut
          .map((x) => x.fim)
          .sort()
          .pop();
      const top = [...rr].sort((a, b) => b.v - a.v).slice(0, 5);
      $("#ucDet").innerHTML =
        `<div class="rkdet"><h4><span>${esc(ucSel)}</span><button data-ucx="1" style="min-height:26px;padding:0 8px;font-size:12px">Fechar</button></h4><p>${pos ? pos + "º no geral · " : ""}${brl(tt)} em ${mk.length} ${mk.length === 1 ? "mês" : "meses"} · média ${brl(tt / Math.max(1, mk.length))}/mês · primeiro em ${kLabel(mk[0])} · último em ${ult ? kLabel(ult) : "—"}</p><p>${Object.entries(
          byY,
        )
          .map(
            ([y, v]) =>
              `${y}: <b style="color:var(--ink);font-weight:500">${brl(v)}</b>`,
          )
          .join(
            " · ",
          )}${pico ? ` · maior mês: ${kLabel(pico)} (${brl(byM[pico])})` : ""}</p>${fv ? `<p>Parcelas que ainda vão cair depois de ${kLabel(S.cartao.ref)}: <b style="color:var(--ink);font-weight:500">${brl(fv)}</b> até ${kLabel(ff)}</p>` : ""}${vs.length ? `<p>Também aparece como: ${vs.map(esc).join(", ")}${nS ? ` · ${nS} parcela${nS === 1 ? "" : "s"} dividida${nS === 1 ? "" : "s"} com outra pessoa` : ""}</p>` : ""}<div class="rkcols">${ms.map((k) => `<div class="c" style="cursor:default" title="${esc(kLabel(k))}: ${esc(brl(byM[k] || 0))}"><div class="stk" style="height:${((byM[k] || 0) / mm) * 85}%"><div style="flex:1"></div></div><span>${k.endsWith("-01") || ms.length <= 14 ? MES[+k.slice(5) - 1].slice(0, 1) + (k.endsWith("-01") ? k.slice(2, 4) : "") : ""}</span></div>`).join("")}</div><div class="uctop"><p style="margin:8px 0 2px;color:var(--mute)">Maiores parcelas</p>${top.map((r) => `<div><span>${esc(kLabel(r.k))}</span><span title="${esc(r.ds)}">${esc(r.ds)}${r.pc && r.pc !== "Única" ? " · " + esc(r.pc) : ""}${r.sh ? " · dividida" : ""}</span><b>${brl(r.v)}</b></div>`).join("")}</div></div>`;
    } else $("#ucDet").innerHTML = "";
    // nomes unificados
    const grupos = D.nomes
        .map((n) => ({ n, v: [...D.vars[n]].filter((x) => x !== n) }))
        .filter((g) => g.v.length),
      ov = S.aliasCartao || {},
      ign = S.aliasCartaoIgn || [];
    $("#ucNn").textContent =
      `· ${D.nomes.length} pessoas a partir de ${new Set(D.R.map((r) => r.raw.trim())).size} grafias`;
    const sug = SUG_C.filter(
      ([a, b]) =>
        D.vars[a] && D.vars[b] && !ign.includes(kNome(a) + ">" + kNome(b)),
    );
    $("#ucSug").innerHTML = sug
      .map(
        ([a, b]) =>
          `<div class="rksug"><span>Pode ser a mesma pessoa? <b>${esc(a)}</b> e <b>${esc(b)}</b></span><button data-ucj="${esc(a)}" data-ucp="${esc(b)}">Juntar</button><button data-uci2="${esc(kNome(a) + ">" + kNome(b))}">São diferentes</button></div>`,
      )
      .join("");
    $("#ucMap").innerHTML = grupos
      .map(
        (g) =>
          `<div class="rkm"><b>${esc(g.n)}</b>${g.v.map((v) => `<span class="chip">${esc(v)}${ov[kNome(v)] || ov[kNome(limpaC(v))] ? ` <a href="#" data-ucs="${esc(v)}" title="Separar" style="color:inherit">×</a>` : ""}</span>`).join("")}</div>`,
      )
      .join("");
  }
  function ucOpen(o) {
    $("#ucBox").hidden = !o;
    $("#tgUc").textContent = o ? "Esconder" : "Mostrar";
    $("#tgUc").setAttribute("aria-expanded", o);
    try {
      localStorage.setItem("fpsa_uc", o ? "1" : "0");
    } catch {}
    S && renderUc();
  }
  $("#tgUc").onclick = () => ucOpen($("#ucBox").hidden);
  $("#segUc").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    ucModo = b.dataset.m;
    S && renderUc();
  };
  $("#ucPat").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    ucPat = b.dataset.p === "1";
    S && renderUc();
  };
  $("#ucAnos").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    ucAno = b.dataset.uca;
    S && renderUc();
  };
  const ucMv = (d) => {
    const k = addM(ucMes, d);
    if (k > curK()) return;
    ucMes = k;
    ucAno = k.slice(0, 4);
    S && renderUc();
  };
  $("#ucPrev").onclick = () => ucMv(-1);
  $("#ucNext").onclick = () => ucMv(1);
  $("#ucCard").addEventListener("click", (e) => {
    if (!S) return;
    let b;
    if ((b = e.target.closest("[data-ucn]"))) {
      ucSel = ucSel === b.dataset.ucn ? "" : b.dataset.ucn;
      renderUc();
      return;
    }
    if ((b = e.target.closest("[data-ucall]"))) {
      ucTudo = b.dataset.ucall === "1";
      renderUc();
      return;
    }
    if ((b = e.target.closest("[data-ucx]"))) {
      ucSel = "";
      renderUc();
      return;
    }
    if ((b = e.target.closest("[data-ucc]"))) {
      const c = b.dataset.ucc;
      if (c.length === 4) {
        ucModo = "ano";
        ucAno = c;
      } else {
        ucModo = "mes";
        ucMes = c;
        ucAno = c.slice(0, 4);
      }
      $("#ucTip").hidden = true;
      renderUc();
      return;
    }
    if ((b = e.target.closest("[data-ucj]"))) {
      const a = b.dataset.ucj,
        p = b.dataset.ucp;
      mutate(`Cartão: “${a}” agrupado com “${p}”`, (s) => {
        s.aliasCartao = s.aliasCartao || {};
        s.aliasCartao[kNome(a)] = p;
      });
      return;
    }
    if ((b = e.target.closest("[data-uci2]"))) {
      const k = b.dataset.uci2;
      mutate("Cartão: nomes mantidos separados", (s) => {
        s.aliasCartaoIgn = s.aliasCartaoIgn || [];
        if (!s.aliasCartaoIgn.includes(k)) s.aliasCartaoIgn.push(k);
      });
      return;
    }
    if ((b = e.target.closest("[data-ucs]"))) {
      e.preventDefault();
      const v = b.dataset.ucs;
      mutate(`Cartão: “${v}” separado`, (s) => {
        const o = s.aliasCartao || {};
        delete o[kNome(v)];
        delete o[kNome(limpaC(v))];
      });
      return;
    }
  });
  $("#ucJuntar").onclick = () => {
    if (!S) return;
    const D = ucData(),
      ns = D.nomes,
      gs = [
        ...new Set(
          D.R.map((r) => r.raw.trim()).filter((r) => /\/|\se\s/i.test(r)),
        ),
      ].sort();
    form(
      "Juntar dois nomes",
      [
        {
          k: "de",
          label: "Este nome (pode ser um nome dividido, ex.: Rejane/Elaine)",
          type: "list",
          value: "",
          options: [...ns, ...gs],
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
        mutate(`Cartão: “${a}” agrupado com “${p}”`, (s) => {
          s.aliasCartao = s.aliasCartao || {};
          s.aliasCartao[kNome(a)] = p;
        });
      },
      {
        ok: "Juntar",
        info: "Só muda o agrupamento deste quadro. As compras continuam com o nome original.",
      },
    );
  };
  const ucCols = $("#ucCols");
  ucCols.addEventListener("mousemove", (e) => {
    const b = e.target.closest("[data-uci]"),
      T = $("#ucTip");
    if (!b || !ucColD) {
      T.hidden = true;
      return;
    }
    const x = ucColD.colD[+b.dataset.uci];
    if (!x || !x.t) {
      T.hidden = true;
      return;
    }
    T.innerHTML =
      `<b>${esc(x.c.length === 4 ? x.c : kLabel(x.c))} · ${esc(brl(x.t))}</b>` +
      x.o
        .map((v, i) =>
          v > 0
            ? `<div><span><i style="background:${ucColD.ser[i].c}"></i>${esc(ucColD.ser[i].n)}</span><span>${esc(brl(v))}</span></div>`
            : "",
        )
        .join("") +
      (x.lid
        ? `<div style="margin-top:4px;color:var(--mute)"><span>Quem mais usou</span><span>${esc(x.lid[0])}</span></div>`
        : "");
    T.hidden = false;
    const w = T.offsetWidth,
      h = T.offsetHeight;
    T.style.left = Math.min(innerWidth - w - 8, e.clientX + 14) + "px";
    T.style.top = Math.max(8, e.clientY - h - 12) + "px";
  });
  ucCols.addEventListener("mouseleave", () => {
    $("#ucTip").hidden = true;
  });
  try {
    ucOpen(localStorage.getItem("fpsa_uc") === "1");
  } catch {
    ucOpen(false);
  }
  // Importa o histórico da planilha "FATURAS Cartão" para a base (formato {"2024-01":[[pessoa,valor,descrição,parcela,data],…]}, JSON ou gzip+base64)
  window.fpsaImportCartaoHist = async (x) => {
    if (typeof x === "string") {
      const b = Uint8Array.from(atob(x), (c) => c.charCodeAt(0));
      x = JSON.parse(
        await new Response(
          new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip")),
        ).text(),
      );
    }
    if (!S || !S.cartao) throw new Error("Base ainda não carregou");
    const ks = Object.keys(x).filter(
      (k) => /^\d{4}-\d\d$/.test(k) && k < S.cartao.ref && Array.isArray(x[k]),
    );
    mutate(
      `Cartão: histórico da planilha importado (${ks.length} meses, ${kLabel(ks.sort()[0])} a ${kLabel(ks[ks.length - 1])})`,
      (s) => {
        s.cartao.hist = s.cartao.hist || {};
        ks.forEach((k) => (s.cartao.hist[k] = x[k]));
      },
    );
    return ks.length;
  };
  $("#mbPrev").onclick = () => {
    mbOff--;
    S && renderCart();
  };
  $("#mbNext").onclick = () => {
    mbOff++;
    S && renderCart();
  };
  $("#mbHoje").onclick = () => {
    mbOff = 0;
    S && renderCart();
  };
  $("#mbHoje").textContent = "Mês aberto";
  $("#fCt").oninput = () => S && renderCart();
  ["#ctPes"].forEach((s) => ($(s).onchange = () => S && renderCart()));
  const setSit = (v) => {
    ctSitV = v;
    [...$("#ctSit").children].forEach((x) =>
      x.classList.toggle("on", x.dataset.f === v),
    );
  };
  $("#ctSit").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    setSit(b.dataset.f);
    S && renderCart();
  };
  $("#ctLimpa").onclick = () => {
    $("#fCt").value = "";
    $("#ctPes").value = "";
    setSit("");
    S && renderCart();
  };
  $("#ctPrev").onclick = () => {
    if (ctOff > 0) {
      ctOff--;
      S && renderCart();
    }
  };
  $("#ctNext").onclick = () => {
    ctOff++;
    S && renderCart();
  };
  $("#ctHoje").onclick = () => {
    ctOff = 0;
    S && renderCart();
  };
  $("#segGa").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    gaModo = b.dataset.m;
    [...$("#segGa").children].forEach((x) => x.classList.toggle("on", x === b));
    S && renderCart();
  };
  $("#gaAnos").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    gaAno = b.dataset.g;
    S && renderCart();
  };
  const ctF = (i) => {
    const ps = [
        ...new Set(S.cartao.itens.map((x) => x.pessoa).filter(Boolean)),
      ].sort(),
      cs = [
        ...new Set([
          "Santander",
          "Inter",
          ...S.cartao.itens.map((x) => x.cartao).filter(Boolean),
        ]),
      ];
    return [
      { k: "desc", label: "Descrição", type: "text", value: i.desc, req: 1 },
      {
        k: "pessoa",
        label: "Pessoa",
        type: "list",
        value: i.pessoa,
        options: ps,
      },
      {
        k: "valor",
        label: "Valor da parcela",
        type: "money",
        value: i.valor,
        req: 1,
      },
      {
        k: "pa",
        label: `Parcela de ${kLabel(S.cartao.ref)} (1 se for única)`,
        type: "text",
        value: i.pa || 1,
      },
      {
        k: "pn",
        label: "Total de parcelas (1 = única)",
        type: "text",
        value: i.pn || 1,
      },
      {
        k: "data",
        label: "Data da compra",
        type: "date",
        value: i.data || today(),
      },
      {
        k: "cat",
        label: "Categoria (opcional)",
        type: "list",
        value: i.cat || "",
        options: catsCt(),
      },
    ];
  };
  const regrasCt = () =>
    S.cartao.regras && S.cartao.regras.length ? S.cartao.regras : FC.REGRAS_PADRAO;
  const catsCt = () =>
    [
      ...new Set([
        ...regrasCt().map((r) => r.cat),
        ...S.cartao.itens.map((x) => x.cat),
      ]),
    ]
      .filter(Boolean)
      .sort();
  const fixCt = (o) => {
    const pn = Math.max(1, parseInt(o.pn) || 1);
    return {
      desc: o.desc,
      pessoa: o.pessoa,
      valor: o.valor,
      data: o.data,
      pn,
      pa: Math.min(pn, Math.max(1, parseInt(o.pa) || 1)),
      ...(o.cat ? { cat: o.cat } : {}),
    };
  };
  $("#bCompra").onclick = () =>
    need() &&
    S.cartao &&
    form(
      "Nova compra no cartão",
      ctF({}),
      (o) =>
        o.valor &&
        mutate(`Cartão: ${o.desc} (${o.pessoa || "—"}) ${brl(o.valor)}`, (s) =>
          s.cartao.itens.push({ id: uid(), ...fixCt(o), pg: false }),
        ),
      {
        info: `Entra na tabela de ${kLong(S.cartao.ref)}. Nos meses seguintes a parcela avança sozinha e some quando acabar.`,
      },
    );

