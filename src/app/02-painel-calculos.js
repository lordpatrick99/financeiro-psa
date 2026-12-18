  /* ---------- juros mensais ---------- */
  const MES = [
    "Janeiro",
    "Fevereiro",
    "Março",
    "Abril",
    "Maio",
    "Junho",
    "Julho",
    "Agosto",
    "Setembro",
    "Outubro",
    "Novembro",
    "Dezembro",
  ];
  const ymk = (y, m) => y + "-" + pad(m + 1);
  const kLabel = (k) => {
    const [y, m] = k.split("-");
    return MES[+m - 1].slice(0, 3) + "/" + y;
  };
  const nextM = (d) => FC.nextM(d, today());
  // datas que antes eram fixas no código agora vêm de S.cfg (Configurações)
  const cfg = () => FC.cfgDe(S);
  const desde = (e) => FC.desde(e, cfg(), today());
  const prevM = (k) => {
    const [y, m] = k.split("-").map(Number);
    return m === 1 ? y - 1 + "-12" : y + "-" + pad(m - 1);
  };
  const ativos = () => S.emprestimos.filter((e) => !e.encerrado);
  const tx = (e) => FC.tx(e, S.taxa);
  const jur = (e) => FC.jur(e, S.taxa);
  const dueOn = (e, y, m) => FC.dueOn(e, y, m, S, today());
  let calY = new Date().getFullYear(),
    calM = new Date().getMonth(),
    nF = "all",
    jmF = "pend";
  // nome do mês aparece entre as setas já ao abrir, antes de os dados chegarem
  {
    const mesHoje = MES[calM] + " " + calY;
    ["#cMes", "#ctMes"].forEach((q) => {
      const el = $(q);
      if (el && !el.textContent.trim()) el.textContent = mesHoje;
    });
  }
  const mDiff = FC.mDiff;
  const lancOcc = FC.lancOcc;
  let occCache = {},
    occVer = null;
  function occMonth(y, m) {
    if (occVer !== S) {
      occCache = {};
      occVer = S;
    }
    const ck = ymk(y, m);
    if (occCache[ck]) return occCache[ck];
    return (occCache[ck] = occMonthRaw(y, m));
  }
  function occMonthRaw(y, m) {
    const k = ymk(y, m),
      o = [];
    S.lanc.forEach((l) => {
      const x = lancOcc(l, y, m);
      if (x) o.push(x);
    });
    S.emprestimos.forEach((e) => {
      const ev = dueOn(e, y, m);
      if (ev)
        o.push({
          src: "j",
          e,
          id: e.id,
          key: ev.key,
          date: ev.date,
          tipo: "j",
          desc: e.quem,
          valor: ev.valor,
          pago: ev.pago,
          cat: "Juros de empréstimo",
          tag: "empréstimo",
        });

      if (e.saida && e.data.slice(0, 7) === k)
        o.push({
          src: "s",
          e,
          id: e.id,
          key: k,
          date: e.data,
          tipo: "d",
          desc: "Empréstimo para " + e.quem,
          valor: e.valor,
          pago: true,
          cat: "Empréstimo",
          tag: "saída",
        });
    });
    return o.sort((a, b) => a.date.localeCompare(b.date));
  }
  const stOf = (x) => {
    const t = today();
    return x.pago ? "ok" : x.date < t ? "late" : x.date === t ? "hoje" : "fut";
  };
  const sign = (x) => (x.tipo === "d" ? -1 : 1);
  function pendentesAte(y, m) {
    const t = today(),
      cur = t.slice(0, 7),
      end = ymk(y, m),
      o = [];
    let [yy, mm] = cur.split("-").map(Number);
    mm--;
    // atrasados de meses anteriores
    atrasados().forEach((x) => {
      if (x.key < cur) o.push(x);
    });
    for (let i = 0; i < 120 && ymk(yy, mm) <= end; i++) {
      occMonth(yy, mm).forEach((x) => {
        if (!x.pago && x.src !== "s" && x.src !== "v") o.push(x);
      });
      if (++mm > 11) {
        mm = 0;
        yy++;
      }
    }
    return o;
  }
  function atrasados() {
    const t = today(),
      cur = t.slice(0, 7),
      o = [];
    const ini = cfg().atrasosDesde;
    let [y, m] = ini.split("-").map(Number);
    m--;
    for (let i = 0; i < 240 && ymk(y, m) <= cur; i++) {
      occMonth(y, m).forEach((x) => {
        if (!x.pago && x.src !== "s" && x.date < t && x.date >= ini + "-01")
          o.push(x);
      });
      if (++m > 11) {
        m = 0;
        y++;
      }
    }
    return o;
  }
  const payBtn = (x) =>
    x.src === "s"
      ? "<span></span>"
      : `<button class="pay ${x.pago ? "on" : stOf(x) === "late" ? "late" : ""}" data-a="pay" data-s="${x.src}" data-id="${esc(x.id)}" data-k="${x.key}" title="${x.pago ? "Pago — toque para desfazer" : "Marcar como pago"}" aria-label="${x.pago ? "Desfazer pagamento" : "Marcar como pago"}">${x.pago ? "✓" : "○"}</button>`;
  function renderCal() {
    const t = today(),
      all = occMonth(calY, calM),
      q = ($("#fN").value || "").toLowerCase();
    const evs = all.filter(
      (x) =>
        (nF === "all" ||
          (nF === "j"
            ? x.tipo === "j" || x.cat === "Juros de empréstimo"
            : x.tipo === nF || (nF === "r" && x.tipo === "j"))) &&
        (!q || (x.desc + " " + x.cat).toLowerCase().includes(q)),
    );
    $("#cMes").textContent = MES[calM] + " " + calY;
    const first = new Date(calY, calM, 1).getDay(),
      dim = new Date(calY, calM + 1, 0).getDate();
    let h =
      ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"]
        .map((d) => `<div class="h">${d}</div>`)
        .join("") + '<div class="d x"></div>'.repeat(first);
    for (let d = 1; d <= dim; d++) {
      const ds = ymk(calY, calM) + "-" + pad(d);
      h += `<div class="d${ds === t ? " today" : ""}"><div class="dn">${d}</div>${evs
        .filter((x) => x.date === ds)
        .map(
          (x) =>
            `<button class="ev t${x.tipo} ${x.pago ? "" : "pend"} ${stOf(x) === "late" ? "atr" : ""}" data-a="pay" data-s="${x.src}" data-id="${esc(x.id)}" data-k="${x.key}" title="${esc(x.desc)}: ${brl(x.valor)}">${esc(x.desc.split(" ")[0])} ${brl(x.valor).replace(",00", "")}</button>`,
        )
        .join("")}</div>`;
    }
    $("#cal").innerHTML = h;
    // stats
    const cx = all.filter((x) => x.src !== "v" && x.src !== "s"),
      sm = (f) => cx.filter(f).reduce((a, x) => a + x.valor, 0);
    const resM = sm((x) => x.tipo !== "d") - sm((x) => x.tipo === "d"),
      recP = sm((x) => x.tipo !== "d"),
      recR = sm((x) => x.tipo !== "d" && x.pago),
      desP = sm((x) => x.tipo === "d"),
      desR = sm((x) => x.tipo === "d" && x.pago),
      isJ = (x) => x.tipo === "j" || x.cat === "Juros de empréstimo",
      jP = sm(isJ),
      jR = sm((x) => isJ(x) && x.pago);
    const fut = ymk(calY, calM) >= t.slice(0, 7),
      pend = fut ? pendentesAte(calY, calM) : [],
      prevFim = S.conta.saldo + pend.reduce((a, x) => a + sign(x) * x.valor, 0);
    $("#nStats").innerHTML =
      `<div><span>Caixa de Negócios</span><b>${brl(S.conta.saldo)}</b><small><a href="#" id="ajSaldo" style="color:inherit">ajustar saldo</a></small></div>` +
      `<div><span>Receitas do mês</span><b class="pos">${brl(recP)}</b><small>recebido ${brl(recR)}</small></div>` +
      `<div><span>Despesas do mês</span><b class="negt">${brl(desP)}</b><small>pago ${brl(desR)}</small></div>` +
      `<div><span>Juros de empréstimos</span><b>${brl(jP)}</b><small>recebido ${brl(jR)}${jP > 0.005 ? ` · <b class="pct ${jR / jP >= 0.999 ? "pos" : ""}">${Math.round((jR / jP) * 100)}%</b>` : ""}</small></div>` +
      `<div style="border-color:${resM < -0.005 ? "var(--neg)" : "var(--line)"}"><span>Resultado de ${MES[calM].toLowerCase()}</span><b class="${resM < -0.005 ? "negt" : "pos"}">${resM < -0.005 ? "−" : ""}${brl(Math.abs(resM))}</b><small>${resM < -0.005 ? "falta para fechar o mês" : Math.abs(resM) < 0.005 ? "mês fechado no zero" : "sobra no mês"}${(() => {
        const pm = calM ? calM - 1 : 11,
          py = calM ? calY : calY - 1,
          ant = FC.fluxo(occMonth(py, pm)).resultado,
          df = resM - ant;
        return Math.abs(df) < 0.005
          ? " · igual ao mês anterior"
          : ` · <span class="${df > 0 ? "pos" : "negt"}">${df > 0 ? "+" : "−"}${brl(Math.abs(df))}</span> vs ${MES[pm].slice(0, 3).toLowerCase()}`;
      })()}</small></div>` +
      (() => {
        const at = ativos(),
          nC = new Set(at.map((e) => kNome(nomeJ(e.quem)))).size;
        return `<div><span>Clientes ativos</span><b>${nC}</b><small>${at.length} empréstimo${at.length === 1 ? "" : "s"} em aberto</small></div>`;
      })();
    // lista por dia
    $("#sideT").textContent = "Lançamentos de " + MES[calM].toLowerCase();
    let run = 0,
      L = "";
    const days = [...new Set(evs.map((x) => x.date))];
    const mesAt = ymk(calY, calM) === t.slice(0, 7);
    let mk = false;
    days.forEach((ds) => {
      const it = evs.filter((x) => x.date === ds);
      run += cx
        .filter((x) => x.date === ds)
        .reduce((a, x) => a + sign(x) * x.valor, 0);
      if (mesAt && !mk && ds > t) {
        mk = true;
        L += `<div class="nowl"><span>${days.includes(t) ? "Depois de hoje" : `Hoje · ${t.slice(8)}/${t.slice(5, 7)}`}</span><small>daqui pra baixo é previsão</small></div>`;
      }
      L +=
        `<div class="dayh ${ds === t ? "hoje" : ds > t ? "fut" : ""}"><span>${ds.slice(8)}/${ds.slice(5, 7)}${ds === t ? " · hoje" : ""}</span><span class="run ${run < -0.005 ? "neg" : run > 0.005 ? "pos" : ""}">no mês ${run < -0.005 ? "−" : run > 0.005 ? "+" : ""}${brl(Math.abs(run))}</span></div>` +
        it
          .map(
            (x) =>
              `<div class="lr${x.pago || x.src === "s" ? "" : " pend" + (stOf(x) === "late" ? " atr" : x.date === t ? " hj" : "")}"><span class="ic ${x.tipo}">${x.tipo === "d" ? "−" : x.tipo === "j" ? "%" : "+"}</span><span class="ds" data-a="edl" data-s="${x.src}" data-id="${esc(x.id)}" data-k="${x.key}"><b>${esc(x.desc)}</b><small>${esc(x.cat)}${x.tag ? " · " + esc(x.tag) : ""}${x.ovr ? " · valor deste mês" : ""}${x.src === "l" && x.l.inv ? " · ↔ investimento" : ""}${!x.pago && stOf(x) === "late" ? ' · <span class="negt">atrasado</span>' : ""}</small></span><b class="num ${x.tipo === "d" ? "negt" : "pos"}">${x.tipo === "d" ? "−" : "+"}${brl(x.valor)}</b>${payBtn(x)}</div>`,
          )
          .join("");
    });
    $("#cList").innerHTML =
      L ||
      `<div class="empty">${vazio("Nenhum lançamento neste mês.", "#nRec", "+ Receita")}</div>`;
    // lista rolável: ao trocar de mês, abre já no dia de hoje
    {
      const box = $("#cList"),
        chave = calY + "-" + calM;
      if (box.dataset.mes !== chave) {
        box.dataset.mes = chave;
        const h = box.querySelector(".dayh.hoje, .nowl");
        box.scrollTop = h ? Math.max(0, h.offsetTop - box.offsetTop - 40) : 0;
      }
    }
    // alertas
    const hoje = occMonth(
        new Date().getFullYear(),
        new Date().getMonth(),
      ).filter((x) => x.date === t && !x.pago && x.src !== "s"),
      at = atrasados();
    const row = (x) =>
      `<div class="lr"><span class="ic ${x.tipo}">${x.tipo === "d" ? "−" : x.tipo === "j" ? "%" : "+"}</span><span><b>${esc(x.desc)}</b><small>${x.date.slice(8)}/${x.date.slice(5, 7)} · ${esc(x.cat)}</small></span><b class="num">${brl(x.valor)}</b>${payBtn(x)}</div>`;
    const blk = (ls, cl, tt, id) => {
      const tot = ls.reduce((s, x) => s + x.valor, 0),
        op = alxOpen.has(id);
      return `<div class="alert cmp ${cl} ${op ? "open" : ""}" data-alx="${id}"><div class="alh"><b class="${cl ? "" : "negt"}">${tt}</b>${ls.length === 1 ? row(ls[0]) : `<span class="alsum">${ls.length} lançamentos · ${brl(tot)}</span><button type="button" class="alx" aria-expanded="${op}">${op ? "Recolher" : "Ver todos"}</button>`}</div>${ls.length > 1 ? `<div class="alb">${ls.map(row).join("")}</div>` : ""}</div>`;
    };
    let a = "";
    if (hoje.length) a += blk(hoje, "h", "Vence hoje", "hoje");
    if (at.length) a += blk(at, "", "Atrasados", "atr");
    $("#alerta").innerHTML = a;
    $("#tabBadge").textContent = hoje.length + at.length || "";
    // juros do mês (lista rápida)
    const isJr = (x) =>
      x.src === "j" ||
      (x.src === "l" && x.tipo === "r" && x.cat === "Juros de empréstimo");
    const jm = all.filter(isJr),
      jPend = jm.filter((x) => !x.pago),
      jVis = jmF === "pend" ? jPend : jm;
    $("#jmT").textContent = "Juros de " + MES[calM].toLowerCase();
    $("#jmSub").textContent = jm.length
      ? `Recebido ${brl(jm.filter((x) => x.pago).reduce((a, x) => a + x.valor, 0))} de ${brl(jm.reduce((a, x) => a + x.valor, 0))} · faltam ${jPend.length} (${brl(jPend.reduce((a, x) => a + x.valor, 0))})`
      : "Nenhum juro neste mês";
    $("#jmList").innerHTML =
      jVis
        .map((x) => {
          const st = stOf(x);
          return `<div class="lr"><span class="ic j">%</span><span class="ds" style="cursor:pointer" ${x.src === "j" ? `data-a="edE" data-id="${esc(x.id)}"` : `data-a="edl" data-s="${x.src}" data-id="${esc(x.id)}" data-k="${x.key}"`}><b>${esc(x.desc)}</b><small>dia ${x.date.slice(8)}/${x.date.slice(5, 7)}${st === "late" ? ' · <span class="negt">atrasado</span>' : st === "hoje" ? " · <b>vence hoje</b>" : x.pago ? " · recebido" : ""}</small></span><b class="num pos">${brl(x.valor)}</b>${x.pago ? payBtn(x) : `<button class="pay ${st === "late" ? "late" : ""}" data-a="jrRec" data-s="${x.src}" data-id="${esc(x.id)}" data-k="${x.key}" title="Recebi ${esc(brl(x.valor))}" aria-label="Marcar como recebido">○</button>`}</div>`;
        })
        .join("") ||
      `<p class="empty">${jmF === "pend" && jm.length ? "Tudo recebido neste mês. ✓" : "Nada por aqui."}</p>`;
    // histórico de juros
    const by = {};
    S.recebimentos.forEach((x) => (by[x.key] = (by[x.key] || 0) + x.valor));
    S.lanc.forEach((l) => {
      if (l.cat !== "Juros de empréstimo" || l.tipo !== "r") return;
      if (l.h)
        by[l.data.slice(0, 7)] = (by[l.data.slice(0, 7)] || 0) + +l.valor;
      else
        Object.entries(l.pagos || {}).forEach(
          ([k, v]) => (by[k] = (by[k] || 0) + +v),
        );
    });
    const kAll = Object.keys(by)
        .filter((k) => k <= today().slice(0, 7))
        .sort(),
      anos = [...new Set(kAll.map((k) => k.slice(0, 4)))].reverse();
    if (!hmAno || !anos.includes(hmAno)) hmAno = anos[0] || "";
    const byY = {};
    kAll.forEach(
      (k) => (byY[k.slice(0, 4)] = (byY[k.slice(0, 4)] || 0) + by[k]),
    );
    $("#hmSub").textContent = anos.length
      ? `Total de ${anos[anos.length - 1]} até hoje: ${brl(kAll.reduce((a, k) => a + by[k], 0))}`
      : "Histórico guardado no Drive";
    $("#hmAnos").hidden = hmModo !== "mes";
    $("#hmAnos").innerHTML = anos
      .map(
        (a) =>
          `<button data-a2="${a}" class="${a === hmAno ? "on" : ""}">${a}</button>`,
      )
      .join("");
    const ks =
        hmModo === "ano"
          ? anos
          : kAll.filter((k) => k.startsWith(hmAno)).reverse(),
      val = (k) => (hmModo === "ano" ? byY[k] : by[k]),
      mx = Math.max(1, ...ks.map(val));
    $("#hm").innerHTML =
      (hmModo === "mes" && ks.length
        ? `<div class="r" style="font-weight:600"><span>Total ${hmAno}</span><span></span><span class="num">${brl(byY[hmAno] || 0)}</span></div>`
        : "") +
        ks
          .map(
            (k) =>
              `<div class="r"><span>${hmModo === "ano" ? k : kLabel(k)}</span><div class="t"><div style="width:${(val(k) / mx) * 100}%"></div></div><span class="num">${brl(val(k))}</span></div>`,
          )
          .join("") ||
      '<p class="empty">Quando você marcar juros como recebidos, o total de cada mês aparece aqui.</p>';
    renderRk();
    // fixos e parcelados
    const rl = S.lanc.filter(
      (l) => (l.rec === "fixo" || l.rec === "parc") && lancOcc(l, calY, calM),
    );
    {
      const oc = rl.map((l) => lancOcc(l, calY, calM)),
        vd = rl.reduce(
          (s, l, i) =>
            s + (l.tipo === "d" ? +(oc[i] && oc[i].valor) || +l.valor || 0 : 0),
          0,
        ),
        vr = rl.reduce(
          (s, l, i) =>
            s + (l.tipo !== "d" ? +(oc[i] && oc[i].valor) || +l.valor || 0 : 0),
          0,
        );
      $("#recT").innerHTML =
        `Fixos e parcelados de ${MES[calM].toLowerCase()} <small class="accs">${rl.length} lançamento${rl.length === 1 ? "" : "s"}${vd ? " · " + brl(vd) + " em despesas" : ""}${vr ? " · " + brl(vr) + " em receitas" : ""}</small>`;
    }
    $("#recList").innerHTML =
      rl
        .map((l) => {
          const inv = S.investimentos.find((i) => i.id === l.inv);
          return `<div class="lr"><span class="ic ${l.tipo}">${l.tipo === "d" ? "−" : "+"}</span><span class="ds" data-a="edl" data-s="l" data-id="${esc(l.id)}" data-k=""><b>${esc(l.desc)}</b><small>${l.rec === "fixo" ? "todo mês, dia " + (+l.dia || +l.data.slice(8)) + (l.fim ? " até " + kLabel(l.fim) : "") : (+l.parcOff ? "parcelas " + (1 + +l.parcOff) + " a " + (+l.parcN + +l.parcOff) + " desde " : l.parcN + " parcelas desde ") + kLabel(l.data.slice(0, 7))}${inv ? " · lança em " + esc(inv.nome) + " (" + (l.origem === "juros" ? "Dinheiro Juros" : "Dinheiro Patrick") + ")" : ""}</small></span><b class="num ${l.tipo === "d" ? "negt" : "pos"}">${brl(l.valor)}</b><span></span></div>`;
        })
        .join("") || '<p class="empty">Nenhum fixo ou parcelado neste mês.</p>';
  }

  let kpPer = (() => {
    try {
      return +localStorage.getItem("fpsa_per") || 30;
    } catch {
      return 30;
    }
  })();
  const PERTXT = {
      1: "hoje",
      7: "em 7 dias",
      30: "em 30 dias",
      365: "em 1 ano",
    },
    PERCT = { 1: "hoje", 7: "em 7d", 30: "em 30d", 365: "em 1 ano" };
  const dAdd = (d, n) => {
    const x = new Date(d + "T12:00");
    x.setDate(x.getDate() + n);
    return x.toISOString().slice(0, 10);
  };
  // pontos da série diária (um por dia) no período escolhido em #per
  function serPts(i) {
    const ser = S.serie || {},
      ks = Object.keys(ser).sort(),
      t = today(),
      cur = (ser[t] || [])[i];
    let pts = [];
    if (kpPer === 1) {
      const prev = ks.filter((k) => k < t).pop();
      pts = prev ? [ser[prev][i], cur] : [cur];
    } else {
      const ini = dAdd(t, -kpPer),
        antes = ks.filter((k) => k <= ini).pop();
      let last = antes ? ser[antes][i] : undefined;
      for (let d = ini; d <= t; d = dAdd(d, 1)) {
        if (ser[d]) last = ser[d][i];
        if (last !== undefined) pts.push(last);
      }
    }
    pts = pts.filter((v) => typeof v === "number");
    if (!pts.length) pts = [cur || 0];
    return { pts, ks, t };
  }
  /* gráfico grande do Disponível (cabeçalho) */
  function heroChart() {
    const { pts } = serPts(6),
      a = pts[0],
      b = pts[pts.length - 1],
      df = b - a,
      pc = a ? (df / Math.abs(a)) * 100 : 0,
      tr = Math.abs(df) < 0.005 ? "flat" : df > 0 ? "up" : "down";
    const dEl = $("#hDelta"),
      cEl = $("#hChart");
    if (!dEl || !cEl) return;
    if (pts.length < 2) {
      dEl.className = "hdelta flat";
      dEl.innerHTML = `<span>O gráfico começa a partir de hoje</span>`;
      cEl.innerHTML = "";
      return;
    }
    const pcs = Math.abs(pc).toLocaleString("pt-BR", {
      maximumFractionDigits: 1,
      minimumFractionDigits: Math.abs(pc) < 10 ? 1 : 0,
    });
    dEl.className = "hdelta " + tr;
    dEl.innerHTML =
      tr === "flat"
        ? `<span>Estável ${PERCT[kpPer]}</span>`
        : `${tr === "up" ? IC.up : IC.down}<b>${df > 0 ? "+" : "−"}${brl(Math.abs(df))}</b><span>${df > 0 ? "+" : "−"}${pcs}% ${PERCT[kpPer]}</span>`;
    const W = 600,
      H = 96,
      mn = Math.min(...pts),
      mx = Math.max(...pts),
      rg = mx - mn || 1,
      n = pts.length - 1;
    const xy = pts.map((v, j) => [
      (j / n) * W,
      mx === mn ? H / 2 : 6 + (1 - (v - mn) / rg) * (H - 12),
    ]);
    const line = xy
        .map(
          (p, j) => (j ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1),
        )
        .join(" "),
      L = xy[xy.length - 1];
    cEl.className = "hchart " + tr;
    cEl.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Evolução do Disponível ${PERTXT[kpPer]}"><defs><linearGradient id="hcg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".20"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs><path d="${line} L${W} ${H} L0 ${H} Z" fill="url(#hcg)"/><path class="ln" d="${line}" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg><i class="hdot" style="left:${((L[0] / W) * 100).toFixed(2)}%;top:${((L[1] / H) * 100).toFixed(2)}%"></i>`;
  }
  function spark(i) {
    const { pts, ks, t } = serPts(i),
      cur = pts[pts.length - 1];
    const a = pts[0],
      b = pts[pts.length - 1],
      df = b - a,
      pc = a ? (df / Math.abs(a)) * 100 : 0,
      tr = Math.abs(df) < 0.005 ? "flat" : df > 0 ? "up" : "down";
    const desde = ks[0],
      curto = kpPer > 1 && desde && desde > dAdd(t, -kpPer);
    const txt =
      pts.length < 2
        ? "sem histórico"
        : tr === "flat"
          ? `estável ${PERCT[kpPer]}`
          : `${df > 0 ? "+" : "−"}${Math.abs(pc).toLocaleString("pt-BR", { maximumFractionDigits: 1, minimumFractionDigits: Math.abs(pc) < 10 ? 1 : 0 })}% ${PERCT[kpPer]}`;
    const tit =
      pts.length < 2
        ? "O app guarda um ponto por dia a partir de agora"
        : `${df >= 0 ? "+" : "−"}${brl(Math.abs(df))} ${PERTXT[kpPer]}${curto ? ` · histórico desde ${desde.slice(8)}/${desde.slice(5, 7)}` : ""}`;
    const W = 92,
      H = 30,
      mn = Math.min(...pts),
      mx = Math.max(...pts),
      rg = mx - mn || 1,
      n = Math.max(pts.length - 1, 1);
    const xy =
      pts.length < 2
        ? [
            [0, H / 2],
            [W, H / 2],
          ]
        : pts.map((v, j) => [
            (j / n) * W,
            mx === mn ? H / 2 : 3 + (1 - (v - mn) / rg) * (H - 6),
          ]);
    const line = xy
        .map(
          (p, j) => (j ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1),
        )
        .join(" "),
      gid = "g" + i + "_" + kpPer;
    const svg = `<svg class="spk" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".22"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs><path class="ar" d="${line} L${W} ${H} L0 ${H} Z" fill="url(#${gid})"/><path class="ln" d="${line}" pathLength="1"/></svg>`;
    return { tr, txt, tit, svg };
  }
  const AVC = [
    "#5b7bd5",
    "#e0875a",
    "#6a4fd1",
    "#d0606a",
    "#8a929e",
    "#2f9e74",
    "#c4952b",
    "#3b9fc4",
    "#b2569e",
    "#6b8e23",
  ];
  const avCor = (n) => {
    let h = 0;
    for (const ch of String(n)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return AVC[h % AVC.length];
  };
  const avIni = (n) => {
    const w = String(n || "?")
      .replace(/[()]/g, " ")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    return (
      w.length > 1 ? w[0][0] + w[1][0] : (w[0] || "?").slice(0, 2)
    ).toUpperCase();
  };
  function mergeSeed() {
    try {
      const r = localStorage.getItem("fpsa_serie_seed");
      if (!r || !S) return false;
      const o = JSON.parse(r);
      let n = 0;
      Object.entries(o).forEach(([d, v]) => {
        if (!S.serie[d] && Array.isArray(v) && d < today()) {
          S.serie[d] = v;
          n++;
        }
      });
      localStorage.removeItem("fpsa_serie_seed");
      return n > 0;
    } catch {
      return false;
    }
  }
  /* patrimônio total ao lado do Disponível */
  function renderPat(c) {
    const el = $("#hPat");
    if (!el) return;
    const { pts } = serPts(7),
      a = pts[0],
      df = c.patrimonio - a,
      tem = pts.length > 1 && Math.abs(df) >= 0.005;
    el.innerHTML = `<span>Patrimônio total</span><b>${brl(c.patrimonio)}</b>${
      tem
        ? `<em class="${df > 0 ? "up" : "down"}">${df > 0 ? "+" : "−"}${brl(Math.abs(df))} ${PERCT[kpPer]}</em>`
        : ""
    }`;
  }
  /* indicadores de resultado: rendimento, juros do mês, atraso e concentração */

