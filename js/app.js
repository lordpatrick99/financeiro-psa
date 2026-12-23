/* GERADO por tools/montar.mjs a partir de src/app/*.js — edite os módulos, não este arquivo. */
{
  const $ = (s) => document.querySelector(s);
  const esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const brl = (v) =>
    (+v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const num = (s) => {
    s = String(s ?? "").replace(/[R$\s]/g, "");
    if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
    const n = parseFloat(s);
    return isFinite(n) ? n : 0;
  };
  const uid = () =>
    Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const pad = (n) => String(n).padStart(2, "0");
  const today = () => {
    const d = new Date();
    return (
      d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate())
    );
  };
  const fdate = (i) => (i ? i.split("-").reverse().join("/") : "—");
  const fdt = (t) => {
    const d = new Date(t);
    return (
      pad(d.getDate()) +
      "/" +
      pad(d.getMonth() + 1) +
      "/" +
      d.getFullYear() +
      " " +
      pad(d.getHours()) +
      ":" +
      pad(d.getMinutes())
    );
  };
  // estado vazio com ação: o botão aciona o mesmo botão "+" da seção
  const vazio = (txt, go, rot) =>
    `<div class="vz"><p>${txt}</p>${go ? `<button type="button" class="sm pri" data-go="${go}">${rot}</button>` : ""}</div>`;
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-go]");
    if (!b) return;
    const alvo = document.querySelector(b.dataset.go);
    alvo && !alvo.disabled && alvo.click();
  });
  const TIPOS = { cdb: "CDB", imovel: "Imóvel / obra", outro: "Reposição" };
  let S = null,
    ref = null,
    undo = [],
    timer = null,
    saving = false,
    again = false,
    invF = "all",
    canWrite = true;

  const norm = (d) => {
    d.aportado = +d.aportado || 0;
    d.taxa = d.taxa ?? 0.3;
    d.conta = d.conta || { saldo: 0 };
    d.cartao = d.cartao && typeof d.cartao === "object" ? d.cartao : null;
    if (d.cartao) {
      d.cartao.itens = d.cartao.itens || [];
      d.cartao.meses = d.cartao.meses || {};
      d.cartao.fech = d.cartao.fech || {};
      d.cartao.hist =
        d.cartao.hist && typeof d.cartao.hist === "object" ? d.cartao.hist : {};
    }
    for (const k of [
      "emprestimos",
      "investimentos",
      "ca",
      "historico",
      "quitados",
      "recebimentos",
      "lanc",
    ])
      d[k] = Array.isArray(d[k]) ? d[k] : [];
    d.aliasJuros =
      d.aliasJuros && typeof d.aliasJuros === "object" ? d.aliasJuros : {};
    d.aliasIgn = Array.isArray(d.aliasIgn) ? d.aliasIgn : [];
    d.aliasCartao =
      d.aliasCartao && typeof d.aliasCartao === "object" ? d.aliasCartao : {};
    d.aliasCartaoIgn = Array.isArray(d.aliasCartaoIgn) ? d.aliasCartaoIgn : [];
    d.cfg = d.cfg && typeof d.cfg === "object" ? d.cfg : {};
    d.serie =
      d.serie && typeof d.serie === "object" && !Array.isArray(d.serie)
        ? d.serie
        : {};
    // AlenPay: clientes, contratos fechados e ajustes do simulador
    d.alenpay = d.alenpay && typeof d.alenpay === "object" ? d.alenpay : {};
    d.alenpay.clientes = Array.isArray(d.alenpay.clientes)
      ? d.alenpay.clientes
      : [];
    d.alenpay.contratos = Array.isArray(d.alenpay.contratos)
      ? d.alenpay.contratos
      : [];
    d.alenpay.cfg =
      d.alenpay.cfg && typeof d.alenpay.cfg === "object" ? d.alenpay.cfg : {};
    return d;
  };
  const calc = () => FC.calc(S);

  // Cache local dos dados do app.
  //
  // Antes isto era uma chave do localStorage com ~305 KB de JSON. O problema não
  // era o tamanho e sim a forma: localStorage é síncrono, então ler no boot
  // parava a thread principal antes da primeira pintura, e gravar serializava o
  // estado inteiro a cada alteração. IndexedDB lê e grava fora da thread e
  // guarda o objeto direto, sem JSON.stringify no caminho.
  //
  // As preferências pequenas (fpsa_tema, fpsa_view, fpsa_pin...) continuam no
  // localStorage de propósito: são poucos bytes e lidas em código síncrono.
  const Cache = (() => {
    const BANCO = "alenbank";
    const LOJA = "cache";
    const CHAVE = "dados";
    const LS = "financeiro_psa_cache"; // de onde migramos, e para onde caímos

    let pDb = null;
    function db() {
      if (!pDb)
        pDb = new Promise((ok, falha) => {
          if (typeof indexedDB === "undefined")
            return falha(new Error("sem indexedDB"));
          const r = indexedDB.open(BANCO, 1);
          r.onupgradeneeded = () => {
            if (!r.result.objectStoreNames.contains(LOJA))
              r.result.createObjectStore(LOJA);
          };
          r.onsuccess = () => ok(r.result);
          r.onerror = () => falha(r.error || new Error("open falhou"));
          r.onblocked = () => falha(new Error("bloqueado"));
        }).catch((e) => {
          pDb = null; // deixa tentar de novo numa próxima chamada
          throw e;
        });
      return pDb;
    }

    function tx(modo, fn) {
      return db().then(
        (d) =>
          new Promise((ok, falha) => {
            const t = d.transaction(LOJA, modo);
            let pedido;
            try {
              pedido = fn(t.objectStore(LOJA));
            } catch (e) {
              try { t.abort(); } catch {}
              return falha(e);
            }
            t.oncomplete = () => ok(pedido ? pedido.result : undefined);
            t.onerror = () => falha(t.error || new Error("tx falhou"));
            t.onabort = () => falha(t.error || new Error("tx abortada"));
          }),
      );
    }

    // Gravação: só a última versão interessa. Se chegarem várias seguidas
    // enquanto uma está em voo, as do meio são descartadas.
    let gravando = false;
    let proximo = null;
    async function escoar() {
      if (gravando) return;
      gravando = true;
      try {
        while (proximo !== null) {
          const v = proximo;
          proximo = null;
          try {
            await tx("readwrite", (s) => s.put(v, CHAVE));
          } catch {
            // IndexedDB indisponível (aba anônima, cota, objeto não clonável):
            // o localStorage ainda segura o estado, que é o que importa.
            try { localStorage.setItem(LS, JSON.stringify(v)); } catch {}
          }
        }
      } finally {
        gravando = false;
      }
    }

    return {
      // Devolve o objeto do estado, ou null. Nunca lança.
      async ler() {
        try {
          const v = await tx("readonly", (s) => s.get(CHAVE));
          if (v !== undefined && v !== null) return v;
        } catch {}
        // Primeira abertura depois da migração: aproveita o que o localStorage
        // ainda tiver, passa para o IndexedDB e limpa os 305 KB de lá.
        let antigo = null;
        try {
          const c = localStorage.getItem(LS);
          if (c) antigo = JSON.parse(c);
        } catch {}
        if (antigo) {
          try {
            await tx("readwrite", (s) => s.put(antigo, CHAVE));
            localStorage.removeItem(LS);
          } catch {}
        }
        return antigo;
      },

      gravar(S) {
        proximo = S;
        return escoar();
      },

      async apagar() {
        try { await tx("readwrite", (s) => s.delete(CHAVE)); } catch {}
        try { localStorage.removeItem(LS); } catch {}
      },
    };
  })();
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

  /* ---------- mudanças, desfazer e salvamento ---------- */
  function mutate(msg, fn) {
    if (!canWrite) {
      toast("Sem permissão para salvar nesta visualização.");
      return;
    }
    undo.push(JSON.stringify(S));
    undoMsg.push(msg);
    pend.push(msg);
    if (undo.length > 30) {
      undo.shift();
      undoMsg.shift();
    }
    $("#bUndo").title = "Desfazer: " + msg;
    window.__mxMut = Date.now(); // os números só animam após uma ação sua
    fn(S);
    occVer = null;
    S.historico.unshift({ t: Date.now(), txt: msg });
    S.historico = S.historico.slice(0, 200);
    S.atualizado = Date.now();
    render();
    queue();
    toast(msg, true);
    $("#bUndo").disabled = false;
  }
  let undoMsg = [],
    pend = []; // mensagens ainda não salvas (vão para o log de auditoria)
  // ponte para js/alenpay.js (mesmos dados, desfazer e salvamento no Drive)
  window.FPSA = {
    get S() {
      return S;
    },
    mutate: (m, f) => mutate(m, f),
    form: (...a) => form(...a),
    toast: (...a) => toast(...a),
    need: () => need(),
    pdfGo: (f) => pdfGo(f),
    pdfDoc: () => pdfDoc(),
    pdfOut: (P, n) => pdfOut(P, n),
    selic: () => selicAtual(),
    extenso: (v) => extenso(v),
  };
  function doUndo() {
    if (!undo.length) return;
    window.__mxMut = Date.now();
    S = norm(JSON.parse(undo.pop()));
    const m = undoMsg.pop();
    pend.push("Desfeito: " + (m || "última alteração"));
    render();
    queue();
    toast("Desfeito: " + (m || "última alteração"));
    $("#bUndo").disabled = !undo.length;
    $("#bUndo").title = undo.length
      ? "Desfazer: " + undoMsg[undoMsg.length - 1]
      : "Nada para desfazer";
  }
  const GS =
    typeof google !== "undefined" && google.script && google.script.run;
  const API_PADRAO =
    "https://script.google.com/macros/s/AKfycbz_nQzFW8du2pzn6ATmKgUmUqQwjfxpWPIGe1ABe9TFsNgSQ3V-BHHQc_irWn7MNXzK/exec";
  const CFG = {
    get url() {
      try {
        return localStorage.getItem("fpsa_api_url") || API_PADRAO;
      } catch {
        return API_PADRAO;
      }
    },
    get key() {
      try {
        return localStorage.getItem("fpsa_api_key") || "";
      } catch {
        return "";
      }
    },
  };
  // Firebase (js/nuvem.js) quando configurado; senão, a API antiga do Drive
  const FB = !!(window.Nuvem && Nuvem.ativo),
    temDrive = !!(CFG.url && CFG.key),
    REMOTE = !FB && !GS && temDrive,
    ONLINE = FB || GS || REMOTE,
    ONDE = FB ? "nuvem" : "Drive";
  const api = (fn, ...a) => (FB ? Nuvem[fn](...a) : apiDrive(fn, ...a));
  const apiDrive = (fn, ...a) =>
    GS && !FB
      ? new Promise((ok, no) =>
          google.script.run
            .withSuccessHandler(ok)
            .withFailureHandler(no)
            [fn](...a),
        )
      : fetch(CFG.url, {
          method: "POST",
          body: JSON.stringify({ k: CFG.key, fn, a }),
          redirect: "follow",
        })
          .then((r) => r.json())
          .then((j) => {
            if (j.erro) throw new Error(j.erro);
            return j.r;
          });
  function conectar() {
    form(
      "Conectar à sua base",
      [
        {
          k: "key",
          label: "Chave de acesso",
          type: "text",
          value: CFG.key,
          req: 1,
        },
        {
          k: "url",
          label: "Endereço da API (só mude se trocar a API)",
          type: "text",
          value: CFG.url,
          req: 1,
        },
      ],
      (o) => {
        try {
          localStorage.setItem("fpsa_api_key", o.key.trim());
          if (o.url.trim() !== API_PADRAO)
            localStorage.setItem("fpsa_api_url", o.url.trim());
          else localStorage.removeItem("fpsa_api_url");
        } catch {}
        location.reload();
      },
      {
        ok: "Conectar",
        info: "Fica salvo só neste aparelho. Os dados continuam no arquivo financeiro-psa-db.json do seu Drive.",
      },
    );
  }
  let ver = 0,
    info = {};
  // grava no IndexedDB sem esperar: o Cache já engole os erros e descarta
  // gravações intermediárias quando chegam várias seguidas
  const cache = () => {
    Cache.gravar(S);
  };
  function queue() {
    cache();
    clearTimeout(timer);
    if (!ONLINE) {
      status("err", "Sem conexão configurada");
      return;
    }
    status("busy", "Salvando…");
    timer = setTimeout(() => {
      timer = null;
      flush();
    }, 700);
  }
  async function flush() {
    if (saving) {
      again = true;
      return;
    }
    saving = true;
    again = false;
    try {
      const msgs = pend.splice(0);
      let r;
      try {
        r = await api("salvar", JSON.stringify(S), ver, msgs);
      } catch (e) {
        pend.unshift(...msgs);
        throw e;
      }
      if (r.conflito) {
        S = norm(JSON.parse(r.data));
        ver = r.versao;
        undo = [];
        undoMsg = [];
        render();
        toast(
          "Havia uma alteração mais nova feita em outro aparelho. Carreguei ela: confira e refaça sua última mudança, se precisar.",
        );
      } else {
        ver = r.versao;
        status("ok", `Salvo ${FB ? "na nuvem" : "no Drive"} às ` + fdt(Date.now()).slice(11));
      }
    } catch (e) {
      status("err", "Não salvou — tentando de novo");
      setTimeout(queue, 4000);
    }
    saving = false;
    if (again) flush();
  }
  function status(k, t) {
    const s = $("#st");
    s.className = "pill " + k;
    s.lastElementChild.textContent = t;
    // No celular o selo encolhe para um pontinho colorido e o texto some da tela.
    // O rótulo acessível e o title mantêm o significado em qualquer largura.
    s.setAttribute("aria-label", t);
    s.title = t;
    // desconectado: o selo vira um botão que abre o "Conectar"
    if (k === "err") {
      s.setAttribute("role", "button");
      s.tabIndex = 0;
      s.title = t + " — toque para conectar o app à sua base";
    } else {
      s.removeAttribute("role");
      s.removeAttribute("tabindex");
    }
  }
  let tt;
  function toast(m, u) {
    $("#tMsg").textContent = m;
    $("#tUndo").style.display = u ? "" : "none";
    $("#toast").classList.add("on");
    clearTimeout(tt);
    tt = setTimeout(() => $("#toast").classList.remove("on"), 5000);
  }

  /* ---------- formulários ---------- */
  function form(title, fields, onOk, opts = {}) {
    const d = $("#dlg");
    d.innerHTML =
      `<h3>${esc(title)}</h3>${opts.top || ""}${opts.info ? `<p class="note" style="max-width:none;margin-top:-4px">${esc(opts.info)}</p>` : ""}` +
      fields
        .map((f) => {
          if (f.type === "radio")
            return `<div class="fl">${esc(f.label)}<div class="rad">${f.options.map((o, i) => `<label><input type="radio" name="${f.k}" value="${o[0]}" ${(f.value ?? f.options[0][0]) === o[0] ? "checked" : ""}><span>${esc(o[1])}<small>${esc(o[2] || "")}</small></span></label>`).join("")}</div></div>`;
          if (f.type === "select")
            return `<label class="fl">${esc(f.label)}<select name="${f.k}">${f.options.map((o) => `<option value="${o[0]}" ${f.value === o[0] ? "selected" : ""}>${esc(o[1])}</option>`).join("")}</select></label>`;
          if (f.type === "list")
            return `<label class="fl">${esc(f.label)}<input name="${f.k}" list="dl_${f.k}" value="${esc(f.value ?? "")}"><datalist id="dl_${f.k}">${f.options.map((o) => `<option value="${esc(o)}">`).join("")}</datalist></label>`;
          if (f.type === "check")
            return `<label class="fl chk"><input type="checkbox" name="${f.k}" ${f.value ? "checked" : ""}>${esc(f.label)}</label>`;
          const v =
            f.type === "money"
              ? f.value != null && f.value !== ""
                ? String(f.value).replace(".", ",")
                : ""
              : (f.value ?? "");
          return `<label class="fl">${esc(f.label)}<input name="${f.k}" type="${f.type === "date" ? "date" : f.type === "month" ? "month" : "text"}" ${f.type === "money" ? 'inputmode="decimal" placeholder="0,00"' : ""} ${f.type === "month" ? 'pattern="\\d{4}-\\d{2}" placeholder="AAAA-MM"' : ""} value="${esc(v)}" ${f.req ? "required" : ""}></label>`;
        })
        .join("") +
      `<div class="ft">${opts.del ? '<button type="button" class="del" id="dDel">Excluir</button>' : ""}<button type="button" id="dX">Cancelar</button><button class="pri">${esc(opts.ok || "Salvar")}</button></div>`;
    const close = () => $("#ov").classList.remove("on");
    d.onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(d),
        o = {};
      fields.forEach(
        (f) =>
          (o[f.k] =
            f.type === "money"
              ? num(fd.get(f.k))
              : f.type === "check"
                ? fd.get(f.k) === "on"
                : String(fd.get(f.k) ?? "").trim()),
      );
      close();
      onOk(o);
    };
    $("#dX").onclick = close;
    if (opts.del)
      $("#dDel").onclick = () => {
        close();
        opts.del();
      };
    $("#toast").classList.remove("on");
    $("#ov").classList.add("on");
    setTimeout(() => d.querySelector("input,select")?.focus(), 30);
  }
  $("#ov").onclick = (e) => {
    if (e.target.id === "ov") $("#ov").classList.remove("on");
  };
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") $("#ov").classList.remove("on");
  });
  const need = () => {
    if (!S) {
      toast("Os dados ainda não carregaram.");
      return false;
    }
    return true;
  };

  const ORIG = [
    [
      "juros",
      "Dinheiro Juros",
      "pago com o rendimento dos empréstimos: soma em Dinheiro Juros",
    ],
    [
      "repor",
      "Juros repondo o Patrick",
      "soma em Dinheiro Juros e abate o mesmo valor do Dinheiro Patrick",
    ],
    [
      "banco",
      "Dinheiro Patrick",
      "saiu do seu dinheiro: soma em Dinheiro Patrick",
    ],
  ];
  function invMov(inv, origem, v, parc) {
    if (!inv) return;
    if (origem === "banco") inv.patrick = (+inv.patrick || 0) + v;
    else inv.juros = (+inv.juros || 0) + v;
    if (origem === "repor") inv.patrick = (+inv.patrick || 0) - v;
    if (inv.parcTot && parc)
      inv.parc = Math.max(0, Math.min(inv.parcTot, (inv.parc || 0) + parc));
  }
  function applyPay(s, id, k, v, jaCx, dest) {
    const L = s.lanc.find((x) => x.id === id);
    L.pagos = L.pagos || {};
    L.semCx = L.semCx || {};
    L.semInv = L.semInv || {};
    L.pagInv = L.pagInv || {};
    if (L.h) {
      L.pagos[k] = +L.valor;
      L.semCx[k] = true;
      L.semInv[k] = true;
      delete L.h;
    }
    const old = L.pagos[k],
      sg = L.tipo === "d" ? -1 : 1;
    if (old != null) {
      if (!L.semCx[k]) s.conta.saldo -= sg * old;
      delete L.semCx[k];
      const t = L.pagInv[k] || { inv: L.inv, origem: L.origem };
      if (!L.semInv[k])
        invMov(
          s.investimentos.find((i) => i.id === t.inv),
          t.origem,
          -old,
          -1,
        );
      delete L.semInv[k];
      delete L.pagInv[k];
      delete L.pagos[k];
    }
    if (v != null) {
      L.pagos[k] = v;
      if (jaCx) L.semCx[k] = true;
      else s.conta.saldo += sg * v;
      const t = dest || { inv: L.inv, origem: L.origem };
      if (t.inv) {
        L.pagInv[k] = { inv: t.inv, origem: t.origem || "juros" };
        invMov(
          s.investimentos.find((i) => i.id === t.inv),
          t.origem || "juros",
          v,
          1,
        );
      }
    }
  }
  const CATS = [
    "Juros de empréstimo",
    "Empréstimo",
    "Imóveis",
    "Investimentos",
    "Aluguel",
    "Cartão",
    "Salário",
    "Outros",
  ];
  const lancF = (l, tipo) => [
    { k: "desc", label: "Descrição", type: "text", value: l.desc, req: 1 },
    { k: "valor", label: "Valor", type: "money", value: l.valor, req: 1 },
    {
      k: "data",
      label:
        l.rec && l.rec !== "unica" ? "Data do primeiro lançamento" : "Data",
      type: "date",
      value: l.data || today(),
    },
    {
      k: "cat",
      label: "Categoria",
      type: "list",
      value: l.cat,
      options: [
        ...new Set([...CATS, ...S.lanc.map((x) => x.cat).filter(Boolean)]),
      ],
    },
    {
      k: "rec",
      label: "Repetir",
      type: "radio",
      value: l.rec || "unica",
      options: [
        ["unica", "Não repete", ""],
        ["fixo", "Fixo todo mês", "Aluguel, conta mensal, aporte…"],
        ["parc", "Parcelado", "Informe o número de parcelas abaixo"],
      ],
    },
    {
      k: "parcN",
      label: "Número de parcelas (se parcelado)",
      type: "text",
      value: l.parcN,
    },
    ...(tipo === "d"
      ? [
          {
            k: "inv",
            label: "Ligar a um investimento (opcional)",
            type: "select",
            value: l.inv || "",
            options: [
              ["", "Nenhum"],
              ...S.investimentos.map((i) => [i.id, i.nome]),
            ],
          },
          {
            k: "origem",
            label: "Ao pagar, entra no investimento como",
            type: "radio",
            value: l.origem || "juros",
            options: ORIG,
          },
        ]
      : []),
  ];
  function novoLanc(tipo) {
    form(
      tipo === "d" ? "Nova despesa" : "Nova receita",
      [
        ...lancF({}, tipo),
        { k: "pago", label: "Já foi pago", type: "check", value: false },
      ],
      (o) => {
        const id = uid();
        mutate(
          `${tipo === "d" ? "Despesa" : "Receita"} criada: ${o.desc} ${brl(o.valor)}`,
          (s) => {
            s.lanc.push({
              id,
              tipo,
              desc: o.desc,
              valor: o.valor,
              data: o.data,
              cat: o.cat,
              rec: o.rec,
              parcN: parseInt(o.parcN) || 0,
              inv: o.inv || "",
              origem: o.origem || "",
              pagos: {},
            });
            if (o.pago) applyPay(s, id, o.data.slice(0, 7), o.valor);
          },
        );
      },
    );
  }
  function editLanc(L, k) {
    const rec = (L.rec === "fixo" || L.rec === "parc") && k,
      [yy, mm] = (k || "2000-01").split("-").map(Number),
      oc = rec ? lancOcc(L, yy, mm - 1) : null;
    const base = lancF({ ...L, valor: oc ? oc.valor : L.valor }, L.tipo);
    form(
      rec ? `Editar · ${kLabel(k)}` : "Editar lançamento",
      rec
        ? [
            {
              k: "esc",
              label: "Aplicar a mudança em",
              type: "radio",
              value: "este",
              options: [
                [
                  "este",
                  "Só " + kLabel(k),
                  "muda só o valor deste mês (ex.: fatura do cartão)",
                ],
                [
                  "prox",
                  `De ${kLabel(k)} em diante`,
                  "os meses anteriores ficam como estão",
                ],
                ["todos", "Todos os meses", "muda o lançamento inteiro"],
              ],
            },
            ...base,
          ]
        : base,
      (o) => {
        const vals = {
          desc: o.desc,
          valor: o.valor,
          cat: o.cat,
          rec: o.rec,
          parcN: parseInt(o.parcN) || 0,
          inv: o.inv || "",
          origem: o.origem || "",
        };
        if (!rec || o.esc === "todos")
          return mutate(`${o.desc} editado`, (s) => {
            const x = s.lanc.find((y) => y.id === L.id);
            Object.assign(x, vals, { data: rec ? x.data : o.data });
            if (!rec && o.data !== L.data) delete x.dia;
            if (rec && x.ovr) delete x.ovr[k];
          });
        if (o.esc === "este")
          return mutate(
            `${L.desc}: valor de ${kLabel(k)} = ${brl(o.valor)}`,
            (s) => {
              const x = s.lanc.find((y) => y.id === L.id);
              x.ovr = x.ovr || {};
              if (o.valor === +x.valor) delete x.ovr[k];
              else x.ovr[k] = o.valor;
            },
          );
        mutate(`${o.desc} alterado de ${kLabel(k)} em diante`, (s) => {
          const x = s.lanc.find((y) => y.id === L.id),
            dia = o.data.slice(8, 10),
            usados = mDiff(x.data.slice(0, 7), k);
          x.fim = prevM(k);
          const n = {
            ...x,
            ...vals,
            id: uid(),
            data: k + "-" + dia,
            pagos: {},
            semCx: {},
            ovr: {},
            excl: {},
            fim: "",
          };
          if (x.rec === "parc" && !o.parcN)
            n.parcN = Math.max(1, (+x.parcN || 1) - usados);
          Object.keys(x.pagos || {}).forEach((key) => {
            if (key >= k) {
              n.pagos[key] = x.pagos[key];
              delete x.pagos[key];
            }
          });
          s.lanc.push(n);
        });
      },
      {
        top:
          L.cat === "Juros de empréstimo" && L.tipo === "r"
            ? pesTopo(L.desc)
            : "",
        del: () => {
          if ((L.rec === "fixo" || L.rec === "parc") && k)
            form(
              "Excluir lançamento",
              [
                {
                  k: "m",
                  label: "O que excluir?",
                  type: "radio",
                  value: "este",
                  options: [
                    ["este", "Só " + kLabel(k), "pula este mês"],
                    ["prox", "Deste mês em diante", "encerra a repetição"],
                    ["todos", "Todos", "apaga o lançamento inteiro"],
                  ],
                },
              ],
              (o) =>
                mutate(`${L.desc}: exclusão (${o.m})`, (s) => {
                  const x = s.lanc.find((y) => y.id === L.id);
                  if (o.m === "este") {
                    x.excl = x.excl || {};
                    x.excl[k] = true;
                  } else if (o.m === "prox") {
                    const [yy, mm] = k.split("-").map(Number);
                    x.fim = mm === 1 ? yy - 1 + "-12" : yy + "-" + pad(mm - 1);
                  } else s.lanc = s.lanc.filter((y) => y.id !== L.id);
                }),
              { ok: "Excluir" },
            );
          else
            mutate(
              `${L.desc} excluído`,
              (s) => (s.lanc = s.lanc.filter((y) => y.id !== L.id)),
            );
        },
      },
    );
  }
  $("#nRec").onclick = () => need() && novoLanc("r");
  $("#nDesp").onclick = () => need() && novoLanc("d");
  $("#nEmp").onclick = () =>
    need() &&
    form(
      "Novo empréstimo",
      [
        ...empF({}),
        {
          k: "saida",
          label:
            "Saiu do caixa de Negócios (deixe desmarcado se saiu do seu dinheiro do Painel)",
          type: "check",
          value: false,
        },
      ],
      (o) =>
        o.valor &&
        mutate(`Empréstimo para ${o.quem}: ${brl(o.valor)}`, (s) => {
          s.emprestimos.unshift({
            id: uid(),
            quem: o.quem,
            valor: o.valor,
            data: o.data,
            venc: o.venc,
            nota: o.nota,
            taxa: o.pct / 100,
            mensal: o.mensal,
            saida: o.saida,
            juroDesde: nextM(o.data),
            pagos: {},
          });
          if (o.saida) s.conta.saldo -= o.valor;
        }),
      {
        info: "Entra na lista de empréstimos do Painel e sai do Disponível de lá. Os juros mensais caem no calendário e entram no caixa de Negócios quando você marca como recebido.",
      },
    );
  document.addEventListener("click", (e) => {
    if (e.target.id === "ajSaldo") {
      e.preventDefault();
      form(
        "Ajustar caixa de Negócios",
        [
          {
            k: "v",
            label: "Saldo atual do caixa (Conta Pagamentos)",
            type: "money",
            value: S.conta.saldo,
            req: 1,
          },
        ],
        (o) =>
          mutate(
            `Caixa de Negócios ajustado para ${brl(o.v)}`,
            (s) => (s.conta.saldo = o.v),
          ),
      );
    }
  });
  $("#segN").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    nF = b.dataset.f;
    [...$("#segN").children].forEach((x) => x.classList.toggle("on", x === b));
    renderCal();
  };
  $("#fN").oninput = () => S && renderCal();
  let hmModo = "mes",
    hmAno = "";
  function hmOpen(o) {
    $("#hmBox").hidden = !o;
    $("#tgHm").textContent = o ? "Esconder" : "Mostrar";
    $("#tgHm").setAttribute("aria-expanded", o);
    try {
      localStorage.setItem("fpsa_hm", o ? "1" : "0");
    } catch {}
  }
  $("#tgHm").onclick = () => hmOpen($("#hmBox").hidden);
  try {
    hmOpen(localStorage.getItem("fpsa_hm") === "1");
  } catch {
    hmOpen(false);
  }
  $("#segHm").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    hmModo = b.dataset.m;
    [...$("#segHm").children].forEach((x) => x.classList.toggle("on", x === b));
    S && renderCal();
  };
  $("#hmAnos").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    hmAno = b.dataset.a2;
    S && renderCal();
  };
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

  /* ---------- importar fatura (PDF / CSV / Excel) com regras de categoria ---------- */
  const carregaScript = (src) =>
    new Promise((ok, no) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = ok;
      s.onerror = () => no(new Error("não consegui carregar " + src));
      document.head.appendChild(s);
    });
  async function lerPdfFatura(file) {
    const base = new URL("js/vendor/", location.href).href;
    const pdfjs = await import(base + "pdf.min.mjs");
    pdfjs.GlobalWorkerOptions.workerSrc = base + "pdf.worker.min.mjs";
    const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
    // fatura com senha (o Santander às vezes usa parte do CPF)
    task.onPassword = (cb, motivo) => {
      const p = prompt(
        motivo === 2
          ? "Senha errada. Digite a senha do PDF da fatura:"
          : "Este PDF tem senha. Digite a senha (geralmente os primeiros números do CPF):",
      );
      if (p == null) task.destroy();
      else cb(p);
    };
    const doc = await task.promise,
      linhas = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const pg = await doc.getPage(n),
        tc = await pg.getTextContent();
      const its = tc.items
        .filter((i) => i.str && i.str.trim())
        .map((i) => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width || 0 }))
        .sort((a, b) => b.y - a.y || a.x - b.x);
      let cur = [],
        y = null;
      const fecha = () => {
        if (!cur.length) return;
        cur.sort((a, b) => a.x - b.x);
        let t = "",
          fim = null;
        for (const i of cur) {
          t += (fim != null && i.x - fim > 1 ? " " : "") + i.s;
          fim = i.x + i.w;
        }
        linhas.push(t);
        cur = [];
      };
      for (const i of its) {
        if (y != null && Math.abs(i.y - y) > 3) fecha();
        if (!cur.length) y = i.y;
        cur.push(i);
      }
      fecha();
    }
    return FC.faturaTexto(linhas, S.cartao.ref);
  }
  async function lerPlanilhaFatura(file) {
    if (/\.csv$|\.txt$/i.test(file.name))
      return FC.faturaTabela(FC.csvLer(await file.text()), S.cartao.ref);
    if (!window.XLSX) await carregaScript("js/vendor/xlsx.full.min.js");
    const wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: "array" });
    let r = [];
    for (const nome of wb.SheetNames) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[nome], { header: 1, raw: true, defval: "" });
      r = r.concat(FC.faturaTabela(rows, S.cartao.ref));
    }
    return r;
  }
  function abrirDlg(html) {
    const d = $("#dlg");
    d.innerHTML = html;
    d.onsubmit = (e) => e.preventDefault();
    $("#toast").classList.remove("on");
    $("#ov").classList.add("on");
    const x = d.querySelector("#dX");
    if (x) x.onclick = () => $("#ov").classList.remove("on");
    return d;
  }
  function abrirImport() {
    if (!need() || !S.cartao) return;
    const d = abrirDlg(
      `<h3>Importar fatura</h3><p class="note" style="max-width:none;margin-top:-4px">As compras entram na fatura de <b>${esc(kLong(S.cartao.ref))}</b>, em ordem de data e com a parcela certa. O campo Pessoa fica em branco para você preencher. O que já está lançado é reconhecido e fica de fora.</p>` +
        `<label class="imp-drop" id="impDrop"><b>Escolher arquivo da fatura</b>PDF, CSV ou Excel (.xls / .xlsx) do Santander<input type="file" id="impF" accept=".pdf,.csv,.txt,.xls,.xlsx,application/pdf,text/csv" hidden></label>` +
        `<p class="note" id="impMsg" style="max-width:none"></p>` +
        `<div class="ft"><button type="button" id="impRg">Regras de categoria</button><button type="button" id="dX">Cancelar</button></div>`,
    );
    const ler = async (f) => {
      if (!f) return;
      $("#impMsg").textContent = "Lendo " + f.name + "…";
      try {
        const lin = /\.pdf$/i.test(f.name) || f.type === "application/pdf"
          ? await lerPdfFatura(f)
          : await lerPlanilhaFatura(f);
        if (!lin.length) {
          $("#impMsg").textContent =
            "Não encontrei compras nesse arquivo. Se for PDF escaneado (imagem), baixe o CSV/Excel no internet banking.";
          return;
        }
        previaImport(
          FC.prepararFatura(lin, itensMes(S.cartao.ref), regrasCt(), S.cartao.itens),
          f.name,
        );
      } catch (e) {
        $("#impMsg").textContent = "Não consegui ler: " + ((e && e.message) || "erro");
      }
    };
    $("#impF").onchange = (e) => ler(e.target.files[0]);
    const dz = $("#impDrop");
    dz.ondragover = (e) => e.preventDefault();
    dz.ondrop = (e) => {
      e.preventDefault();
      ler(e.dataTransfer.files[0]);
    };
    $("#impRg").onclick = abrirRegras;
  }
  function previaImport(L, nome) {
    const novas = L.filter((x) => !x.dup && !x.cred),
      cats = catsCt();
    const linha = (x, i) =>
      `<tr class="${x.dup ? "dup" : ""}"><td><input type="checkbox" data-i="${i}" ${!x.dup && !x.cred ? "checked" : ""} aria-label="Lançar"></td><td>${fdate(x.data).slice(0, 5)}</td><td><input type="text" data-d="${i}" value="${esc(lojaN(x.desc))}">${x.dup ? '<small class="note">já lançada</small>' : x.cred ? '<small class="note">crédito/estorno</small>' : ""}</td><td>${x.pn > 1 ? x.pa + "/" + x.pn : "Única"}</td><td class="n">${brl(x.valor)}</td><td><input type="text" data-c="${i}" list="impCats" value="${esc(x.cat)}" placeholder="Categoria"></td></tr>`;
    const d = abrirDlg(
      `<h3>Conferir fatura</h3><p class="note" style="max-width:none;margin-top:-4px">${esc(nome)} · entra em ${esc(kLong(S.cartao.ref))}. Desmarque o que não quiser lançar.</p>` +
        `<div class="imp-res"><div><span>Encontradas</span><b>${L.length}</b></div><div><span>Novas</span><b>${novas.length}</b></div><div><span>Já lançadas</span><b>${L.filter((x) => x.dup).length}</b></div></div>` +
        `<div class="imp-list"><table><tbody>${L.map(linha).join("")}</tbody></table></div>` +
        `<datalist id="impCats">${cats.map((c) => `<option value="${esc(c)}">`).join("")}</datalist>` +
        `<label class="fl chk" style="margin-top:10px"><input type="checkbox" id="impLembra" checked>Lembrar as categorias que eu mudar nas próximas faturas</label>` +
        `<div class="ft"><button type="button" id="dX">Cancelar</button><button type="button" class="pri" id="impOk">Lançar</button></div>`,
    );
    const atual = () => {
      const sel = [...d.querySelectorAll("[data-i]:checked")].map((c) => L[+c.dataset.i]);
      $("#impOk").textContent = sel.length
        ? `Lançar ${sel.length} compra${sel.length > 1 ? "s" : ""} · ${brl(sel.reduce((s, x) => s + x.valor, 0))}`
        : "Nada marcado";
      $("#impOk").disabled = !sel.length;
    };
    d.addEventListener("change", atual);
    atual();
    $("#impOk").onclick = () => {
      const sel = [...d.querySelectorAll("[data-i]:checked")].map((c) => +c.dataset.i);
      if (!sel.length) return;
      const novasRg = [];
      const itens = sel.map((i) => {
        const x = L[i],
          desc = d.querySelector(`[data-d="${i}"]`).value.trim() || x.desc,
          cat = d.querySelector(`[data-c="${i}"]`).value.trim();
        if (cat && cat !== x.cat && !x.porRegra)
          novasRg.push({ t: FC.chaveFat(x.desc).split(" ").slice(0, 2).join(" "), cat });
        return {
          id: uid(),
          desc,
          pessoa: "",
          valor: x.valor,
          data: x.data,
          pn: x.pn,
          pa: x.pa,
          pg: false,
          ...(cat ? { cat } : {}),
          imp: 1,
        };
      });
      const lembra = $("#impLembra").checked;
      $("#ov").classList.remove("on");
      mutate(
        `Cartão: fatura importada (${itens.length} compra${itens.length > 1 ? "s" : ""}, ${brl(itens.reduce((s, x) => s + x.valor, 0))})`,
        (s) => {
          s.cartao.itens.push(...itens);
          if (lembra && novasRg.length) {
            const rg = (s.cartao.regras && s.cartao.regras.length ? s.cartao.regras : FC.REGRAS_PADRAO).slice();
            novasRg.forEach((r) => r.t && !rg.some((x) => x.t === r.t) && rg.unshift(r));
            s.cartao.regras = rg;
          }
        },
      );
    };
  }
  function abrirRegras() {
    let R = regrasCt().map((r) => ({ t: r.t, cat: r.cat }));
    const desenha = () => {
      const d = abrirDlg(
        `<h3>Regras de categoria</h3><p class="note" style="max-width:none;margin-top:-4px">Se a descrição da compra tiver o trecho, ganha a categoria. Use | para alternativas (ex.: <b>ifood|rappi</b>). A primeira regra que bater vale.</p>` +
          `<div class="regras">${R.map(
            (r, i) =>
              `<div class="rg" style="grid-template-columns:1.4fr 1fr auto"><input type="text" data-t="${i}" value="${esc(r.t)}" placeholder="trecho (ex.: ifood)"><input type="text" data-k="${i}" value="${esc(r.cat)}" placeholder="categoria"><button type="button" class="sm" data-x="${i}" aria-label="Apagar regra">×</button></div>`,
          ).join("")}</div>` +
          `<div class="ft"><button type="button" id="rgNova">+ Regra</button><button type="button" id="rgPad">Voltar ao padrão</button><button type="button" id="dX">Cancelar</button><button type="button" class="pri" id="rgOk">Salvar regras</button></div>`,
      );
      const le = () =>
        (R = R.map((r, i) => ({
          t: d.querySelector(`[data-t="${i}"]`).value.trim(),
          cat: d.querySelector(`[data-k="${i}"]`).value.trim(),
        })));
      d.querySelectorAll("[data-x]").forEach(
        (b) =>
          (b.onclick = () => {
            le();
            R.splice(+b.dataset.x, 1);
            desenha();
          }),
      );
      $("#rgNova").onclick = () => {
        le();
        R.unshift({ t: "", cat: "" });
        desenha();
      };
      $("#rgPad").onclick = () => {
        R = FC.REGRAS_PADRAO.map((r) => ({ ...r }));
        desenha();
      };
      $("#rgOk").onclick = () => {
        le();
        const ok = R.filter((r) => r.t && r.cat);
        $("#ov").classList.remove("on");
        mutate(`Cartão: regras de categoria (${ok.length})`, (s) => (s.cartao.regras = ok));
      };
    };
    desenha();
  }
  $("#bImpFat").onclick = abrirImport;
  /* ---------- PDFs resumidos (cartão por pessoa e empréstimos) ---------- */
  let jsPdfP = null;
  const loadPdf = () =>
    jsPdfP ||
    (jsPdfP = new Promise((ok, er) => {
      if (window.jspdf) return ok(window.jspdf);
      const s = document.createElement("script");
      s.src =
        "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js";
      s.onload = () => ok(window.jspdf);
      s.onerror = () => {
        jsPdfP = null;
        er(new Error("Sem internet para carregar o gerador de PDF"));
      };
      document.head.appendChild(s);
    }));
  const pdfTxt = (s) => String(s ?? "").replace(/ | /g, " ");
  const brlP = (v) => pdfTxt(brl(v));
  const rsP = (v) => {
    v = r2(+v || 0);
    return (
      v.toLocaleString("pt-BR", {
        minimumFractionDigits: v % 1 ? 2 : 0,
        maximumFractionDigits: 2,
      }) + " R$"
    );
  };
  const slugP = (s) =>
    String(s || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^A-Za-z0-9]+/g, " ")
      .trim() || "resumo";
  function pdfDoc() {
    const { jsPDF } = window.jspdf,
      d = new jsPDF({ unit: "mm", format: "a4" });
    let y = 18;
    const L = 16,
      R = 194,
      W = R - L;
    const P = {
      d,
      L,
      R,
      W,
      get y() {
        return y;
      },
      set y(v) {
        y = v;
      },
      need(h) {
        if (y + h > 282) {
          d.addPage();
          y = 18;
        }
      },
      t(s, o = {}) {
        d.setFont("helvetica", o.b ? "bold" : "normal");
        d.setFontSize(o.sz || 10);
        d.setTextColor(...(o.c || [20, 24, 32]));
        const tx = pdfTxt(s);
        if (o.al === "r") d.text(tx, o.x ?? R, y, { align: "right" });
        else d.text(o.w ? d.splitTextToSize(tx, o.w)[0] : tx, o.x ?? L, y);
      },
      line(c = [200, 204, 210]) {
        d.setDrawColor(...c);
        d.setLineWidth(0.3);
        d.line(L, y, R, y);
      },
      box(h, c) {
        d.setFillColor(...c);
        d.roundedRect(L, y, W, h, 2, 2, "F");
      },
    };
    return P;
  }
  function pdfOut(P, nome) {
    const d = P.d,
      n = d.getNumberOfPages();
    for (let i = 1; i <= n; i++) {
      d.setPage(i);
      d.setFont("helvetica", "normal");
      d.setFontSize(8);
      d.setTextColor(140, 144, 150);
      if (n > 1) d.text(`${i}/${n}`, P.R, 290, { align: "right" });
    }
    const blob = d.output("blob"),
      file = new File([blob], nome, { type: "application/pdf" });
    const baixar = () => {
      d.save(nome);
      toast("PDF gerado: " + nome);
    };
    if (
      matchMedia("(pointer:coarse)").matches &&
      navigator.canShare &&
      navigator.canShare({ files: [file] })
    )
      navigator.share({ files: [file], title: nome }).catch((e) => {
        if (e && e.name !== "AbortError") baixar();
      });
    else baixar();
  }
  function pdfGo(fn) {
    loadPdf()
      .then(fn)
      .catch((e) =>
        toast("Não consegui gerar o PDF: " + ((e && e.message) || e)),
      );
  }

  // ---- recibos de aluguel (inquilino salvo; gera PDF mudando só a data) ----
  const AL_PAD = {
    inq: "Milton da Silva Cardoso",
    doc: "",
    imovel: "Travessa Vileta, nº 203 (Casa Fundos)",
    cidade: "Belém/PA",
    cep: "66.087-421",
    valor: 1000,
    parc: 8,
    parcTot: 18,
    locador: "Patrick Souza de Alencar",
    locEnd: "Travessa Vileta, 203 · Belém, Pará, Brasil",
    recibos: [],
  };
  const alDados = () => ({
    ...AL_PAD,
    ...((S && S.aluguel) || {}),
    recibos:
      S && S.aluguel && Array.isArray(S.aluguel.recibos)
        ? S.aluguel.recibos
        : [],
  });
  const p2 = (n) => String(n).padStart(2, "0");
  const alNum = (n, t) => p2(n) + "/" + p2(t);
  function extenso(v) {
    v = Math.round((+v || 0) * 100);
    const rs = Math.floor(v / 100),
      cs = v % 100;
    const U = [
        "",
        "um",
        "dois",
        "três",
        "quatro",
        "cinco",
        "seis",
        "sete",
        "oito",
        "nove",
        "dez",
        "onze",
        "doze",
        "treze",
        "quatorze",
        "quinze",
        "dezesseis",
        "dezessete",
        "dezoito",
        "dezenove",
      ],
      D = [
        "",
        "",
        "vinte",
        "trinta",
        "quarenta",
        "cinquenta",
        "sessenta",
        "setenta",
        "oitenta",
        "noventa",
      ],
      C = [
        "",
        "cento",
        "duzentos",
        "trezentos",
        "quatrocentos",
        "quinhentos",
        "seiscentos",
        "setecentos",
        "oitocentos",
        "novecentos",
      ];
    const ate999 = (n) => {
      if (!n) return "";
      if (n === 100) return "cem";
      const c = Math.floor(n / 100),
        r = n % 100,
        p = [];
      if (c) p.push(C[c]);
      if (r)
        p.push(
          r < 20
            ? U[r]
            : D[Math.floor(r / 10)] + (r % 10 ? " e " + U[r % 10] : ""),
        );
      return p.join(" e ");
    };
    const inteiro = (n) => {
      if (!n) return "zero";
      const G = [
          ["", ""],
          ["mil", "mil"],
          ["milhão", "milhões"],
          ["bilhão", "bilhões"],
        ],
        gs = [];
      while (n > 0) {
        gs.push(n % 1000);
        n = Math.floor(n / 1000);
      }
      const ps = [];
      for (let i = gs.length - 1; i >= 0; i--) {
        const g = gs[i];
        if (!g) continue;
        ps.push({
          g,
          i,
          t:
            i === 1 && g === 1
              ? "mil"
              : ate999(g) + (i ? " " + (g === 1 ? G[i][0] : G[i][1]) : ""),
        });
      }
      return ps
        .map((p, k) =>
          k === 0
            ? p.t
            : (k === ps.length - 1 && (p.g < 100 || p.g % 100 === 0)
                ? " e "
                : " ") + p.t,
        )
        .join("");
    };
    const out = [];
    if (rs)
      out.push(
        inteiro(rs) +
          (rs >= 1e6 && rs % 1e6 === 0 ? " de" : "") +
          (rs === 1 ? " real" : " reais"),
      );
    if (cs) out.push(ate999(cs) + (cs === 1 ? " centavo" : " centavos"));
    return out.join(" e ") || "zero real";
  }
  const dataLonga = (d) => {
    const [y, m, dd] = d.split("-");
    return `${+dd} de ${MES[+m - 1].toLowerCase()} de ${y}`;
  };
  // nome do PDF: "Recibo de Pagamento - Setembro_2026"
  const alArq = (ref) =>
    String(ref || "")
      .normalize("NFC")
      .replace(/[^\p{L}\p{N}]+/gu, "_")
      .replace(/^_+|_+$/g, "")
      .replace(/^./, (c) => c.toUpperCase()) || "Recibo";
  const mesRef = (d) =>
    MES[+d.slice(5, 7) - 1].toLowerCase() + "/" + d.slice(0, 4);
  function alProx(A) {
    const u = A.recibos[0];
    let data = today();
    if (u) {
      const dt = new Date(u.data + "T12:00");
      dt.setMonth(dt.getMonth() + 1);
      data = dt.toISOString().slice(0, 10);
    }
    // contrato editado depois do último recibo (ex.: renovação): vale a parcela escolhida lá
    if (A.prox && (!u || (A.prox.em || 0) > (u.em || 0)))
      return { n: A.prox.n, t: A.prox.t, data };
    if (!u) return { n: A.parc, t: A.parcTot, data };
    return { n: Math.min(u.n + 1, u.t), t: u.t, data };
  }
  let alOpenV = (() => {
    try {
      return localStorage.getItem("fpsa_al") === "1";
    } catch {
      return false;
    }
  })();
  function alOpen(o) {
    alOpenV = o;
    $("#alBox").hidden = !o;
    $("#tgAl").textContent = o ? "Esconder" : "Mostrar";
    $("#tgAl").setAttribute("aria-expanded", o);
    try {
      localStorage.setItem("fpsa_al", o ? "1" : "0");
    } catch {}
    S && renderAlug();
  }
  $("#tgAl").onclick = () => alOpen($("#alBox").hidden);
  function renderAlug() {
    if (!$("#alCt")) return;
    const A = alDados(),
      px = alProx(A);
    $("#alSub").textContent =
      `${A.inq} · ${brl(A.valor)} por mês · próximo recibo ${alNum(px.n, px.t)}`;
    if ($("#alBox").hidden !== !alOpenV) {
      $("#alBox").hidden = !alOpenV;
      $("#tgAl").textContent = alOpenV ? "Esconder" : "Mostrar";
      $("#tgAl").setAttribute("aria-expanded", alOpenV);
    }
    if (!alOpenV) return;
    const pg = Math.min(
      100,
      Math.round(((px.n - 1) / Math.max(px.t, 1)) * 100),
    );
    $("#alCt").innerHTML = `<div class="al-info">
    <div class="al-q"><span class="av" style="--c:${avCor(A.inq)}" aria-hidden="true">${esc(avIni(A.inq))}</span><div><b>${esc(A.inq)}</b><small>${esc(A.imovel)} · ${esc(A.cidade)}${A.cep ? " · CEP " + esc(A.cep) : ""}</small></div></div>
    <dl class="al-kv"><div><dt>Aluguel</dt><dd>${brl(A.valor)}</dd></div><div><dt>Próximo recibo</dt><dd>${alNum(px.n, px.t)}</dd></div><div><dt>Data sugerida</dt><dd>${fdate(px.data)}</dd></div></dl>
    <div class="al-pr" title="${px.n - 1} de ${px.t} parcelas já recebidas"><i style="width:${pg}%"></i></div>
  </div>
  <div class="tools" style="margin-top:12px"><button class="pri" id="alGerar">Gerar recibo em PDF</button><button id="alEdit">Editar contrato</button></div>`;
    $("#alGerar").onclick = alGerarForm;
    $("#alEdit").onclick = alEditForm;
    $("#alHist").innerHTML = A.recibos.length
      ? `<div class="al-h">${A.recibos
          .slice(0, 24)
          .map(
            (r, i) =>
              `<div class="al-r"><span class="al-n">${alNum(r.n, r.t)}</span><span>${fdate(r.data)}<small>ref. ${esc(r.ref)}${r.obs ? ` · <em class="al-obs">${esc(r.obs)}</em>` : ""}</small></span><b class="num">${brl(r.valor)}</b><span class="act"><button class="sm" data-al="pdf" data-i="${i}" title="Baixar PDF de novo">PDF</button><button class="sm ic2" data-al="del" data-i="${i}" title="Apagar do histórico" aria-label="Apagar do histórico">×</button></span></div>`,
          )
          .join("")}</div>`
      : '<p class="empty">Nenhum recibo emitido ainda.</p>';
  }
  $("#alHist").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-al]");
    if (!b || !S) return;
    const A = alDados(),
      r = A.recibos[+b.dataset.i];
    if (!r) return;
    if (b.dataset.al === "pdf") {
      loadPdf().catch(() => {});
      pdfGo(() => pdfRecibo(A, r));
    }
    if (b.dataset.al === "del")
      form(
        `Apagar o recibo ${alNum(r.n, r.t)}?`,
        [],
        () =>
          mutate(`Recibo ${alNum(r.n, r.t)} apagado do histórico`, (s) => {
            s.aluguel.recibos.splice(+b.dataset.i, 1);
          }),
        {
          ok: "Apagar",
          info: "Só tira da lista. O PDF que você já mandou continua valendo.",
        },
      );
  });
  function alEditForm() {
    if (!need()) return;
    const A = alDados();
    form(
      "Contrato de aluguel",
      [
        { k: "inq", label: "Inquilino", type: "text", value: A.inq, req: 1 },
        {
          k: "doc",
          label: "CPF do inquilino (opcional)",
          type: "text",
          value: A.doc,
        },
        { k: "imovel", label: "Imóvel", type: "text", value: A.imovel, req: 1 },
        { k: "cidade", label: "Cidade/UF", type: "text", value: A.cidade },
        { k: "cep", label: "CEP", type: "text", value: A.cep },
        {
          k: "valor",
          label: "Valor do aluguel",
          type: "money",
          value: A.valor,
          req: 1,
        },
        {
          k: "parc",
          label: "Próxima parcela (nº)",
          type: "text",
          value: String(alProx(A).n),
        },
        {
          k: "parcTot",
          label: "Total de parcelas do contrato",
          type: "text",
          value: String(A.parcTot),
        },
        {
          k: "locEnd",
          label: "Endereço no rodapé",
          type: "text",
          value: A.locEnd,
        },
      ],
      (o) => {
        const t = Math.max(1, parseInt(o.parcTot) || A.parcTot),
          n = Math.min(t, Math.max(1, parseInt(o.parc) || 1));
        mutate(`Contrato de aluguel de ${o.inq} atualizado`, (s) => {
          const ant = s.aluguel || {};
          s.aluguel = {
            ...AL_PAD,
            ...ant,
            ...o,
            valor: o.valor,
            parc: n,
            parcTot: t,
            prox: { n, t, em: Date.now() },
            recibos: Array.isArray(ant.recibos) ? ant.recibos : [],
          };
        });
      },
      {
        info: "Ao renovar o contrato, mude o valor, a próxima parcela e o total. Os recibos já emitidos continuam no histórico.",
      },
    );
  }
  function alGerarForm() {
    if (!need()) return;
    const A = alDados(),
      px = alProx(A);
    loadPdf().catch(() => {});
    form(
      "Gerar recibo de aluguel",
      [
        {
          k: "data",
          label: "Data do recibo",
          type: "date",
          value: px.data,
          req: 1,
        },
        { k: "valor", label: "Valor", type: "money", value: A.valor, req: 1 },
        { k: "n", label: "Parcela nº", type: "text", value: String(px.n) },
        {
          k: "t",
          label: "De (total de parcelas)",
          type: "text",
          value: String(px.t),
        },
        {
          k: "ref",
          label: "Mês de referência (vazio = mês da data)",
          type: "text",
          value: "",
        },
        {
          k: "obs",
          label:
            "Observação (opcional · sai em vermelho no recibo, ex.: pago com atraso)",
          type: "text",
          value: "",
        },
      ],
      (o) => {
        if (!o.data || !o.valor) return;
        const t = Math.max(1, parseInt(o.t) || px.t),
          n = Math.min(t, Math.max(1, parseInt(o.n) || px.n)),
          r = {
            n,
            t,
            valor: o.valor,
            data: o.data,
            ref: o.ref || mesRef(o.data),
            obs: o.obs || "",
            em: Date.now(),
          };
        mutate(
          `Recibo de aluguel ${alNum(n, t)} · ${A.inq} · ${brl(o.valor)}`,
          (s) => {
            const ant = s.aluguel || {};
            s.aluguel = {
              ...AL_PAD,
              ...ant,
              valor: o.valor,
              parcTot: t,
              recibos: [
                r,
                ...(Array.isArray(ant.recibos) ? ant.recibos : []),
              ].slice(0, 120),
            };
          },
        );
        pdfGo(() => pdfRecibo(alDados(), r));
      },
      {
        ok: "Gerar PDF",
        info: `${A.inq} · ${A.imovel}. O recibo fica salvo no histórico para baixar de novo.`,
      },
    );
  }
  function pdfRecibo(A, r) {
    const { jsPDF } = window.jspdf,
      d = new jsPDF({
        unit: "mm",
        format: [210, 140],
        orientation: "landscape",
      }),
      INK = [20, 24, 32],
      MU = [112, 118, 128],
      LN = [222, 226, 232],
      ACC = [36, 87, 230];
    const T = (s, x, y, o = {}) => {
      d.setFont("helvetica", o.b ? "bold" : "normal");
      d.setFontSize(o.sz || 10);
      d.setTextColor(...(o.c || INK));
      if (o.cs != null) d.setCharSpace(o.cs);
      d.text(pdfTxt(s), x, y, o.al ? { align: o.al } : undefined);
      if (o.cs != null) d.setCharSpace(0);
    };
    const L = 18,
      R = 192,
      W = R - L,
      num = alNum(r.n, r.t),
      val = brlP(r.valor);
    const via = (y0) => {
      d.setDrawColor(...LN);
      d.setLineWidth(0.35);
      d.roundedRect(L - 4, y0 - 4, W + 8, 124, 4, 4, "S");
      // cabeçalho: RECIBO + nº + valor (blocos escuros, como no modelo)
      T("RECIBO", L + 2, y0 + 11, { sz: 26, b: 1, cs: 0.6 });
      T("Aluguel residencial", L + 2, y0 + 17.5, { sz: 9, c: MU });
      const bw = 48,
        bx = R - 2 - bw;
      d.setFillColor(...INK);
      d.roundedRect(bx, y0 + 2, bw, 16, 2.5, 2.5, "F");
      T("VALOR", bx + 4, y0 + 7.6, {
        sz: 6.5,
        b: 1,
        c: [170, 176, 186],
        cs: 0.5,
      });
      T(val, bx + bw - 4, y0 + 14.2, {
        sz: 13,
        b: 1,
        c: [255, 255, 255],
        al: "right",
      });
      const nw = 30,
        nx = bx - 4 - nw;
      d.setFillColor(242, 244, 247);
      d.roundedRect(nx, y0 + 2, nw, 16, 2.5, 2.5, "F");
      T("Nº", nx + 4, y0 + 7.6, { sz: 6.5, b: 1, c: MU, cs: 0.5 });
      T(num, nx + nw - 4, y0 + 14.2, { sz: 13, b: 1, al: "right" });
      d.setDrawColor(...ACC);
      d.setLineWidth(0.8);
      d.line(L + 2, y0 + 23, L + 16, y0 + 23);
      // corpo: rótulo pequeno + valor
      let y = y0 + 31;
      const lab = (s) => {
        T(s, L + 2, y, { sz: 7, b: 1, c: MU, cs: 0.6 });
        y += 5.5;
      };
      lab("RECEBI(EMOS) DE");
      T(A.inq.toUpperCase(), L + 2, y, { sz: 13, b: 1 });
      if (A.doc) {
        T("CPF " + A.doc, R - 2, y, { sz: 9, c: MU, al: "right" });
      }
      y += 8.5;
      lab("A IMPORTÂNCIA DE");
      T(val, L + 2, y, { sz: 13, b: 1 });
      const ex = extenso(r.valor);
      T("(" + ex + ")", L + 2 + d.getTextWidth(val) + 4, y, {
        sz: 10,
        c: [60, 66, 76],
      });
      y += 8.5;
      lab("REFERENTE A");
      d.setFont("helvetica", "normal");
      d.setFontSize(10.5);
      const ref = `Aluguel de ${r.ref}, parcela ${num} do contrato, do imóvel residencial localizado na ${A.imovel}, ${A.cidade}${A.cep ? ", CEP " + A.cep : ""}.`;
      d.setTextColor(...INK);
      d.text(d.splitTextToSize(pdfTxt(ref), W - 4), L + 2, y, {
        lineHeightFactor: 1.4,
      });
      y += d.splitTextToSize(pdfTxt(ref), W - 4).length * 5.2 + 3;
      if (r.obs) {
        const RED = [208, 47, 47],
          ls = (d.setFont("helvetica", "bold"),
          d.setFontSize(10),
          d.splitTextToSize(pdfTxt(r.obs), W - 12)).slice(0, 2),
          h = 6 + ls.length * 4.6;
        d.setFillColor(253, 236, 236);
        d.roundedRect(L + 2, y - 3, W - 4, h + 3, 2, 2, "F");
        d.setFillColor(...RED);
        d.rect(L + 2, y - 3, 1.2, h + 3, "F");
        T("OBSERVAÇÃO", L + 7, y + 1.2, { sz: 7, b: 1, c: RED, cs: 0.6 });
        d.setFont("helvetica", "bold");
        d.setFontSize(10);
        d.setTextColor(...RED);
        d.text(ls, L + 7, y + 6.2, { lineHeightFactor: 1.35 });
      }
      // rodapé: local e data | assinatura
      const yb = y0 + 104;
      T(`${A.cidade.split("/")[0]}, ${dataLonga(r.data)}`, L + 2, yb, {
        sz: 10.5,
      });
      T(A.locEnd, L + 2, y0 + 117, { sz: 7.5, c: MU });
    };
    via(10);
    const nome = `Recibo de Pagamento - ${alArq(r.ref)}.pdf`;
    const P = { d, R };
    pdfOut(P, nome);
  }

  // ---- cartão: itens de um mês (passado vem do histórico guardado) ----
  function itensCtMes(k) {
    const C = S.cartao;
    if (k >= C.ref)
      return itensMes(k).map((i) => ({
        pessoa: i.pessoa,
        valor: +i.valor || 0,
        desc: i.desc,
        parc: i.pn > 1 ? i.pAt + "/" + i.pn : "Única",
        ult: i.pn > 1 && i.pAt >= i.pn,
        data: i.data || "",
        pg: !!i.pg,
      }));
    return ((C.hist || {})[k] || []).map((h) => {
      const m = /^(\d+)\/(\d+)$/.exec(h[3] || "");
      return {
        pessoa: h[0],
        valor: +h[1] || 0,
        desc: h[2],
        parc: h[3] || "Única",
        ult: m ? +m[1] >= +m[2] : false,
        data: h[4] || "",
        pg: false,
      };
    });
  }
  function itensCtPes(k, p) {
    const r = [];
    itensCtMes(k).forEach((i) => {
      partesC(i.pessoa, i.valor).forEach(([n, v]) => {
        if (kNome(n) === kNome(p))
          r.push({
            ...i,
            valor: r2(v),
            div: partesC(i.pessoa, 1).length > 1 ? i.pessoa : "",
          });
      });
    });
    return r.sort((a, b) => (a.data || "").localeCompare(b.data || ""));
  }
  function nomesCt() {
    const s = new Map(),
      add = (raw) =>
        partesC(raw, 1).forEach(([n]) => {
          if (n && !s.has(kNome(n))) s.set(kNome(n), n);
        });
    S.cartao.itens.forEach((i) => add(i.pessoa));
    return [...s.values()].sort((a, b) => a.localeCompare(b, "pt-BR"));
  }
  function pdfCartao(p, k) {
    const P = pdfDoc(),
      d = P.d,
      its = itensCtPes(k, p),
      k2 = addM(k, 1),
      nx = itensCtPes(k2, p),
      tot = its.reduce((s, i) => s + i.valor, 0),
      tot2 = nx.reduce((s, i) => s + i.valor, 0);
    P.t("Resumo do Cartão Santander", { sz: 10.5, b: 1, c: [90, 96, 104] });
    P.y += 7.5;
    P.t(p, { sz: 20, b: 1 });
    P.y += 8;
    P.t(
      `Fatura de ${kLong(k)}${k >= curK() && k > S.cartao.ref ? " (previsão)" : ""}`,
      { sz: 12 },
    );
    P.y += 8;
    // tabela do mês
    const cx = [P.L + 2, P.L + 20, P.L + 128, P.R - 2];
    P.box(8, [238, 241, 245]);
    P.y += 5.4;
    [
      ["Data", cx[0]],
      ["Descrição", cx[1]],
      ["Parcela", cx[2]],
    ].forEach(([s, x]) => P.t(s, { x, sz: 9, b: 1 }));
    P.t("Valor", { x: cx[3], al: "r", sz: 9, b: 1 });
    P.y += 7;
    if (!its.length) {
      P.t("Nenhuma compra neste mês.", { c: [110, 116, 124] });
      P.y += 7;
    }
    its.forEach((i) => {
      P.need(8);
      P.t(i.data ? fdate(i.data).slice(0, 5) : "—", { x: cx[0], sz: 9.5 });
      P.t(i.desc + (i.div ? ` (parte de ${i.div})` : ""), {
        x: cx[1],
        w: 104,
        sz: 9.5,
      });
      P.t(i.parc + (i.ult ? " · última" : ""), { x: cx[2], sz: 9.5 });
      P.t(brlP(i.valor), { x: cx[3], al: "r", sz: 9.5 });
      P.y += 2.6;
      P.line([228, 231, 235]);
      P.y += 4.4;
    });
    P.need(18);
    P.y += 2;
    P.box(11, [20, 24, 32]);
    P.y += 7.3;
    P.t(`Total de ${MES[+k.slice(5) - 1]}`, {
      x: P.L + 4,
      sz: 11,
      b: 1,
      c: [255, 255, 255],
    });
    P.t(brlP(tot), { x: P.R - 4, al: "r", sz: 13, b: 1, c: [255, 255, 255] });
    P.y += 9;
    if (k === S.cartao.ref) {
      const pago =
        its.filter((i) => i.pg).reduce((s, i) => s + i.valor, 0) +
        ((S.cartao.cred || {})[p] || 0);
      if (pago > 0.005) {
        P.t(
          `Já pago: ${brlP(Math.min(pago, tot))}  ·  Falta: ${brlP(Math.max(0, tot - pago))}`,
          { sz: 10, c: [60, 66, 76] },
        );
        P.y += 7;
      }
    }
    const sai = its.filter((i) => i.ult || i.parc === "Única");
    if (its.length) {
      P.t(
        `${its.length} ${its.length === 1 ? "compra" : "compras"} no mês · ${sai.length} ${sai.length === 1 ? "termina" : "terminam"} em ${MES[+k.slice(5) - 1].toLowerCase()} (${brlP(sai.reduce((s, i) => s + i.valor, 0))})`,
        { sz: 9, c: [110, 116, 124] },
      );
      P.y += 10;
    }
    // prévia do mês seguinte
    P.need(30);
    P.line();
    P.y += 8;
    P.t(`Prévia de ${kLong(k2)}`, { sz: 13, b: 1 });
    P.t(brlP(tot2), { al: "r", sz: 13, b: 1 });
    P.y += 5;
    P.t("Parcelas que continuam (compras novas ainda não entram)", {
      sz: 8.5,
      c: [110, 116, 124],
    });
    P.y += 6;
    if (!nx.length) {
      P.t("Nada previsto para o mês seguinte.", {
        sz: 9.5,
        c: [110, 116, 124],
      });
      P.y += 6;
    }
    nx.forEach((i) => {
      P.need(6);
      P.t(i.desc + (i.div ? ` (parte de ${i.div})` : ""), {
        x: P.L + 2,
        w: 130,
        sz: 9,
        c: [60, 66, 76],
      });
      P.t(i.parc, { x: P.L + 138, sz: 9, c: [60, 66, 76] });
      P.t(brlP(i.valor), { x: P.R - 2, al: "r", sz: 9, c: [60, 66, 76] });
      P.y += 5.2;
    });
    pdfOut(P, `Cartao ${slugP(p)} ${k}.pdf`);
  }
  $("#bFechaCt").onclick = () => {
    if (!need() || !S.cartao) return;
    const C = S.cartao,
      k = C.ref,
      prox = addM(k, 1),
      st = ctFalta(),
      sai = itensMes(k).filter((i) => i.pAt >= i.pn).length;
    form(
      `Fechar ${kLong(k)}?`,
      [],
      () => {
        ctOff = 0;
        mutate(
          `Cartão: ${kLong(k)} fechado · agora em ${kLong(prox)}`,
          (s) => fecharCtMes(s.cartao),
        );
      },
      {
        ok: "Fechar mês",
        info:
          (st.falta > 0.005
            ? `Atenção: ainda faltam ${brl(st.falta)} de ${st.pes} pessoa${st.pes > 1 ? "s" : ""}. Ao fechar, as compras de ${MES[+prox.slice(5) - 1].toLowerCase()} começam como não pagas. `
            : `Tudo pago em ${kLong(k)}. `) +
          `A tabela passa para ${kLong(prox)}: as parcelas avançam${sai ? ` e ${sai} compra${sai > 1 ? "s" : ""} que terminaram saem` : ""}. ${kLong(k)} fica guardado no histórico e no PDF resumo. Se fechar sem querer, toque em Desfazer.`,
      },
    );
  };
  $("#bPdfCt").onclick = () => {
    if (!need() || !S.cartao) return;
    loadPdf().catch(() => {});
    const C = S.cartao,
      ns = nomesCt();
    if (!ns.length) return toast("Ainda não há compras no cartão.");
    const hk = Object.keys(C.hist || {})
        .filter((k) => /^\d{4}-\d\d$/.test(k))
        .sort(),
      ini = hk[0] && hk[0] < C.ref ? hk[0] : C.ref,
      ks = [];
    for (let k = addM(C.ref, 6); k >= ini; k = addM(k, -1)) ks.push(k);
    const sel = $("#ctPes").value,
      ps = sel ? (partesC(sel, 1)[0] || [sel])[0] : "",
      pv = ns.find((n) => kNome(n) === kNome(ps)) || ns[0],
      kv = addM(C.ref, ctOff);
    form(
      "PDF resumido do cartão",
      [
        {
          k: "p",
          label: "Pessoa",
          type: "select",
          value: pv,
          options: ns.map((n) => [n, n]),
        },
        {
          k: "k",
          label: "Mês do cartão",
          type: "select",
          value: kv,
          options: ks.map((k) => [
            k,
            kLong(k) +
              (k === C.ref ? " (atual)" : k > C.ref ? " (previsão)" : ""),
          ]),
        },
      ],
      (o) => pdfGo(() => pdfCartao(o.p, o.k)),
      {
        ok: "Gerar PDF",
        info: "Todas as compras da pessoa no mês escolhido, o total e uma prévia do mês seguinte.",
      },
    );
  };

  // ---- empréstimos por pessoa ----
  function pdfEmp(p) {
    const P = pdfDoc(),
      es = ativos()
        .filter((e) => kNome(e.quem) === kNome(p))
        .sort((a, b) => (b.data || "").localeCompare(a.data || "")),
      jE = (e) => (e.mensal === false ? 0 : jur(e)),
      tb = es.reduce((s, e) => s + (+e.valor || 0), 0),
      tj = es.reduce((s, e) => s + jE(e), 0);
    P.t(`Caixinha ABC - Data ${fdate(today())}`, {
      sz: 11,
      b: 1,
      c: [60, 66, 76],
    });
    P.y += 10;
    P.t(`Empréstimos ${p}`, { sz: 19, b: 1 });
    P.y += 6.5;
    P.t(`Responsável: Angélica  ·  ${MES[new Date().getMonth()]} atualizado`, {
      sz: 10.5,
      c: [60, 66, 76],
    });
    P.y += 9;
    const cx = [P.L + 4, P.L + 70, P.R - 4];
    P.box(8, [238, 241, 245]);
    P.y += 5.4;
    P.t("Dia", { x: cx[0], sz: 9.5, b: 1 });
    P.t("Valor", { x: cx[1], al: "r", sz: 9.5, b: 1 });
    P.t("Juros", { x: cx[2], al: "r", sz: 9.5, b: 1 });
    P.y += 8;
    if (!es.length) {
      P.t("Nenhum empréstimo em aberto.", { c: [110, 116, 124] });
      P.y += 7;
    }
    es.forEach((e) => {
      P.need(8);
      P.t((e.data || "").slice(8, 10) || "—", { x: cx[0], sz: 11 });
      P.t(rsP(e.valor), { x: cx[1], al: "r", sz: 11 });
      P.t("Juros: " + rsP(jE(e)), { x: cx[2], al: "r", sz: 11, b: 1 });
      P.y += 2.8;
      P.line([228, 231, 235]);
      P.y += 5;
    });
    P.need(40);
    P.y += 3;
    P.line([20, 24, 32]);
    P.y += 7;
    P.t("Total bruto", { sz: 11 });
    P.t(rsP(tb), { al: "r", sz: 11, b: 1 });
    P.y += 7;
    P.t("Juros", { sz: 11 });
    P.t(rsP(tj), { al: "r", sz: 11, b: 1 });
    P.y += 5;
    P.box(12, [20, 24, 32]);
    P.y += 8;
    P.t("Total para quitação", {
      x: P.L + 4,
      sz: 12,
      b: 1,
      c: [255, 255, 255],
    });
    P.t(rsP(tb + tj), {
      x: P.R - 4,
      al: "r",
      sz: 14,
      b: 1,
      c: [255, 255, 255],
    });
    P.y += 14;
    pdfOut(P, `Emprestimos ${slugP(p)} ${today()}.pdf`);
  }
  $("#bPdfEmp").onclick = () => {
    if (!need()) return;
    loadPdf().catch(() => {});
    const m = new Map();
    ativos().forEach((e) => {
      const k = kNome(e.quem);
      if (k && !m.has(k)) m.set(k, e.quem);
    });
    const ns = [...m.values()].sort((a, b) => a.localeCompare(b, "pt-BR"));
    if (!ns.length) return toast("Nenhum empréstimo em aberto.");
    let mem = "";
    try {
      mem = localStorage.getItem("fpsa_pdfEmpP") || "";
    } catch {}
    form(
      "PDF resumido de empréstimos",
      [
        {
          k: "p",
          label: "Pessoa",
          type: "select",
          value: ns.includes(mem) ? mem : ns[0],
          options: ns.map((n) => [n, n]),
        },
      ],
      (o) => {
        try {
          localStorage.setItem("fpsa_pdfEmpP", o.p);
        } catch {}
        pdfGo(() => pdfEmp(o.p));
      },
      {
        ok: "Gerar PDF",
        info: "Lista os empréstimos em aberto da pessoa (dia, valor e juros do mês), o total bruto, os juros e o total para quitação. Responsável: Angélica.",
      },
    );
  };
  function prepM(kk) {
    const m = mesBox(kk, true);
    if (!m.edit && m.patrick != null && !(m.ded && m.ded.length)) {
      if (!+m.total) m.total = m.patrick;
      const o = r2(m.total - m.patrick);
      m.ded = o ? [{ id: uid(), n: "Outros", v: o, obs: "" }] : [];
    }
    m.edit = true;
    return m;
  }
  function ctSet(kk, t, id, raw) {
    mutate(
      `Cartão ${kLabel(kk)}: ${{ total: "Total", max: "Máximo de gasto" }[t] || "linha"} alterado`,
      (s) => {
        const m = prepM(kk);
        const val = num(raw),
          it = id
            ? [...(m.ded || []), ...(m.contas || [])].find((x) => x.id === id)
            : null;
        if (t === "total") m.total = val;
        else if (t === "max") m.max = val;
        else if (it) {
          if (t === "dn" || t === "cn") it.n = raw.trim();
          else if (t === "do") it.obs = raw.trim();
          else it.v = val;
        }
        const r = syncSant(s, kk);
        if (r === "já paga")
          setTimeout(
            () =>
              toast(
                `A Fatura Santander de ${kLabel(kk)} já está paga em Negócios — não mudei o valor lá.`,
              ),
            60,
          );
      },
    );
  }
  document.addEventListener("change", (e) => {
    const f = e.target.dataset && e.target.dataset.f;
    if (!f || !S) return;
    const [kk, t, id] = f.split("|"),
      raw = e.target.value;
    setTimeout(() => ctSet(kk, t, id, raw), 0);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.dataset && e.target.dataset.f)
      e.target.blur();
  });
  document.addEventListener("click", (e) => {
    const b = e.target.closest('[data-a^="ct"]');
    if (!b || !S || !S.cartao) return;
    const a = b.dataset.a,
      id = b.dataset.id;
    const I = S.cartao.itens.find((x) => x.id === id);
    if (a === "ctPgAll") {
      const p = b.dataset.p,
        its = itensMes(S.cartao.ref)
          .filter((i) => i.pessoa === p)
          .sort((x, y) => x.data.localeCompare(y.data)),
        tot = its.reduce((s, i) => s + (+i.valor || 0), 0),
        cr = (S.cartao.cred || {})[p] || 0,
        pagoIt = its
          .filter((i) => i.pg)
          .reduce((s, i) => s + (+i.valor || 0), 0),
        falta = Math.max(0, tot - pagoIt - cr);
      const desfazer = () =>
        mutate(
          `${p}: pagamentos de ${kLabel(S.cartao.ref)} desmarcados`,
          (s) => {
            const ids = new Set(its.map((i) => i.id));
            s.cartao.itens.forEach((i) => {
              if (ids.has(i.id)) i.pg = false;
            });
            if (s.cartao.cred) delete s.cartao.cred[p];
          },
        );
      if (falta < 0.005) {
        form(`${p} já pagou tudo`, [], desfazer, {
          ok: "Desmarcar tudo",
          info: `Total de ${kLabel(S.cartao.ref)}: ${brl(tot)}. Desmarcar deixa todas as compras dela como não pagas de novo.`,
        });
        return;
      }
      form(
        `Pagamento de ${p}`,
        [
          {
            k: "modo",
            label: "O que aconteceu?",
            type: "radio",
            value: "tudo",
            options: [
              ["tudo", "Pagou tudo", `${brl(falta)} que faltava`],
              [
                "valor",
                "Pagou só uma parte",
                "as compras mais antigas ficam verdes até onde o valor cobrir",
              ],
            ],
          },
          { k: "v", label: "Valor pago (se foi uma parte)", type: "money" },
        ],
        (o) => {
          if (o.modo === "tudo") {
            mutate(`${p}: pagou tudo (${brl(falta)})`, (s) => {
              const ids = new Set(its.map((i) => i.id));
              s.cartao.itens.forEach((i) => {
                if (ids.has(i.id)) i.pg = true;
              });
              if (s.cartao.cred) delete s.cartao.cred[p];
            });
            setTimeout(autoFecharCt, 700);
            return;
          }
          if (!(o.v > 0)) {
            toast("Informe o valor pago.");
            return;
          }
          mutate(`${p}: pagou ${brl(o.v)} de ${brl(falta)}`, (s) => {
            s.cartao.cred = s.cartao.cred || {};
            let c = (s.cartao.cred[p] || 0) + o.v;
            its.forEach((i) => {
              if (i.pg) return;
              const v = +i.valor || 0;
              if (c >= v - 0.005) {
                const x = s.cartao.itens.find((y) => y.id === i.id);
                x.pg = true;
                c -= v;
              }
            });
            c = Math.round(c * 100) / 100;
            if (c > 0.005) s.cartao.cred[p] = c;
            else delete s.cartao.cred[p];
          });
          setTimeout(autoFecharCt, 700);
        },
        {
          ok: "Confirmar",
          info:
            `${p} deve ${brl(tot)} em ${kLabel(S.cartao.ref)}${pagoIt + cr > 0.005 ? ` · já pagou ${brl(pagoIt + cr)}` : ""} · falta ${brl(falta)}.` +
            (pagoIt + cr > 0.005
              ? ' Para desmarcar tudo, marque "Pagou tudo" e depois toque de novo no ✓.'
              : ""),
        },
      );
      return;
    }
    if (a === "ctFechar") {
      const kk = b.dataset.k,
        prox = addM(kk, 1);
      form(
        `Fechar ${kLong(kk)}?`,
        [],
        () => {
          mutate(`Cartão: ${kLong(kk)} fechado`, (s) => {
            s.cartao.mbBase = prox;
          });
          mbOff = 0;
        },
        {
          ok: "Fechar mês",
          info: `${kLong(kk)} sai da frente e os quadros passam a mostrar ${kLabel(prox)} a ${kLabel(addM(prox, 3))}. Os valores continuam guardados: é só voltar com a seta ‹ para ver. Se fechar sem querer, toque em Desfazer.`,
        },
      );
      return;
    }
    if (a === "ctMais") {
      ctAll = !ctAll;
      renderCart();
      return;
    }
    if (a === "ctPes") {
      const p = b.dataset.p;
      $("#ctPes").value = $("#ctPes").value === p ? "" : p;
      renderCart();
      return;
    }
    if (a === "ctPg" && I) {
      const marcou = !I.pg;
      mutate(`${I.desc} (${I.pessoa}) ${I.pg ? "desmarcado" : "pago"}`, (s) => {
        const x = s.cartao.itens.find((y) => y.id === id);
        x.pg = !x.pg;
      });
      if (marcou) setTimeout(autoFecharCt, 700);
    }
    if (a === "ctEd" && I)
      form(
        "Editar compra",
        ctF(I),
        (o) =>
          mutate(`Cartão: ${o.desc} editado`, (s) =>
            Object.assign(
              s.cartao.itens.find((y) => y.id === id),
              fixCt(o),
            ),
          ),
        {
          del: () =>
            mutate(
              `Cartão: ${I.desc} excluído`,
              (s) =>
                (s.cartao.itens = s.cartao.itens.filter((y) => y.id !== id)),
            ),
        },
      );
    if (a === "ctAdd") {
      const kk = b.dataset.k,
        t = b.dataset.t;
      mutate(
        `Cartão ${kLabel(kk)}: nova ${t === "ded" ? "linha" : "conta"}`,
        (s) => {
          const m = prepM(kk);
          m[t] = m[t] || [];
          m[t].push({
            id: uid(),
            n: t === "ded" ? "Nova linha" : "Nova conta",
            v: 0,
            obs: "",
          });
          syncSant(s, kk);
        },
      );
    }
    if (a === "ctDel") {
      const kk = b.dataset.k,
        t = b.dataset.t;
      mutate(`Cartão ${kLabel(kk)}: linha removida`, (s) => {
        const m = prepM(kk);
        m[t] = (m[t] || []).filter((x) => x.id !== id);
        syncSant(s, kk);
      });
    }
  });

  /* ---------- senha do app ---------- */
  const pinHash = async (p) => {
    const b = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode("fpsa:" + p),
    );
    return [...new Uint8Array(b)]
      .map((x) => x.toString(16).padStart(2, "0"))
      .join("");
  };
  const pinSalvo = () => {
    try {
      return localStorage.getItem("fpsa_pin") || "";
    } catch {
      return "";
    }
  };
  let pinBuf = "";
  const pinDots = () =>
    [...$("#dots").children].forEach((d, i) =>
      d.classList.toggle("on", i < pinBuf.length),
    );
  /* Face ID / digital (WebAuthn): uma chave só deste aparelho, liberada pela biometria */
  const B64 = (buf) =>
    btoa(String.fromCharCode(...new Uint8Array(buf)))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
  const UNB64 = (s) =>
    Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) =>
      c.charCodeAt(0),
    );
  const bioSalvo = () => {
    try {
      return localStorage.getItem("fpsa_bio") || "";
    } catch {
      return "";
    }
  };
  const bioPode = async () => {
    try {
      return (
        !!window.PublicKeyCredential &&
        (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())
      );
    } catch {
      return false;
    }
  };
  const destravar = () => {
    document.documentElement.classList.remove("locked");
    pinBuf = "";
    ultUso = Date.now();
  };
  async function bioCriar() {
    const cred = await navigator.credentials.create({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        rp: { name: "AlenBank", id: location.hostname },
        user: {
          id: crypto.getRandomValues(new Uint8Array(16)),
          name: (window.Nuvem && Nuvem.email) || "AlenBank",
          displayName: "AlenBank",
        },
        pubKeyCredParams: [
          { type: "public-key", alg: -7 },
          { type: "public-key", alg: -257 },
        ],
        authenticatorSelection: {
          authenticatorAttachment: "platform",
          userVerification: "required",
          residentKey: "discouraged",
        },
        timeout: 60000,
        attestation: "none",
      },
    });
    localStorage.setItem("fpsa_bio", B64(cred.rawId));
  }
  let bioRodando = false;
  async function bioAbrir() {
    const id = bioSalvo();
    if (!id || bioRodando) return;
    bioRodando = true;
    $("#lockMsg").textContent = "Olhe para o celular…";
    try {
      await navigator.credentials.get({
        publicKey: {
          challenge: crypto.getRandomValues(new Uint8Array(32)),
          allowCredentials: [
            { type: "public-key", id: UNB64(id), transports: ["internal", "hybrid"] },
          ],
          userVerification: "required",
          rpId: location.hostname,
          timeout: 60000,
        },
      });
      navigator.vibrate && navigator.vibrate(12);
      destravar();
    } catch (e) {
      $("#lockMsg").textContent = pinSalvo()
        ? "Toque no Face ID ou digite a senha"
        : "Toque em Face ID para entrar";
    } finally {
      bioRodando = false;
    }
  }
  const lockUi = () => {
    const bio = !!bioSalvo(),
      pin = !!pinSalvo();
    $("#bBioLock").hidden = !bio;
    $("#dots").hidden = $("#pad").hidden = !pin;
    $("#lockMsg").textContent = bio ? "AlenBank bloqueado" : "Digite sua senha";
  };
  const travar = () => {
    if (!pinSalvo() && !bioSalvo()) return;
    pinBuf = "";
    pinDots();
    lockUi();
    document.documentElement.classList.add("locked");
    $("#ov").classList.remove("on");
    if (bioSalvo()) setTimeout(bioAbrir, 350);
  };
  $("#bBioLock").onclick = bioAbrir;
  // abriu o app já bloqueado (cold start): prepara a tela e chama o Face ID
  if (document.documentElement.classList.contains("locked")) {
    if (!pinSalvo() && !bioSalvo())
      document.documentElement.classList.remove("locked");
    else {
      lockUi();
      if (bioSalvo()) setTimeout(bioAbrir, 500);
    }
  }
  $("#pad").onclick = async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const k = b.dataset.k;
    if (k === "del") {
      pinBuf = pinBuf.slice(0, -1);
      pinDots();
      return;
    }
    if (k === "esq" && FB) {
      if (
        confirm(
          "Tirar a senha e o Face ID deste aparelho e entrar de novo com sua conta Google?",
        )
      ) {
        try {
          localStorage.removeItem("fpsa_pin");
          localStorage.removeItem("fpsa_bio");
        } catch {}
        await Nuvem.sair();
        location.reload();
      }
      return;
    }
    if (k === "esq") {
      const c = prompt("Para tirar a senha, digite a chave de acesso do app:");
      if (c && c.trim() === CFG.key) {
        try {
          localStorage.removeItem("fpsa_pin");
        } catch {}
        document.documentElement.classList.remove("locked");
        toast("Senha removida. Crie outra em Nuvem e backup › Senha do app.");
      } else if (c) $("#lockMsg").textContent = "Chave incorreta";
      return;
    }
    if (pinBuf.length >= 4) return;
    pinBuf += b.textContent;
    pinDots();
    if (pinBuf.length === 4) {
      const ok = (await pinHash(pinBuf)) === pinSalvo();
      if (ok) {
        destravar();
      } else {
        $("#dots").classList.add("err");
        $("#lockMsg").textContent = "Senha errada";
        setTimeout(() => {
          $("#dots").classList.remove("err");
          pinBuf = "";
          pinDots();
        }, 350);
      }
    }
  };
  document.addEventListener("keydown", (e) => {
    if (!document.documentElement.classList.contains("locked")) return;
    if (/^\d$/.test(e.key)) {
      const b = [...$("#pad").children].find((x) => x.textContent === e.key);
      b && b.click();
    } else if (e.key === "Backspace") $("#pad [data-k=del]").click();
  });
  // bloqueia depois de 20 minutos sem uso (com o app aberto ou em segundo plano)
  const SEM_USO = 20 * 60000;
  let escondido = 0,
    ultUso = Date.now();
  ["pointerdown", "keydown", "wheel", "touchstart"].forEach((ev) =>
    document.addEventListener(ev, () => (ultUso = Date.now()), {
      passive: true,
      capture: true,
    }),
  );
  setInterval(() => {
    if (
      !document.hidden &&
      !document.documentElement.classList.contains("locked") &&
      Date.now() - ultUso > SEM_USO
    )
      travar();
  }, 30000);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) escondido = Date.now();
    else if (
      escondido &&
      Date.now() - Math.max(escondido, ultUso) > SEM_USO
    )
      travar();
  });
  $("#bBio").onclick = async () => {
    if (bioSalvo())
      return form(
        "Face ID / digital",
        [],
        () => {
          try {
            localStorage.removeItem("fpsa_bio");
          } catch {}
          toast("Face ID desligado neste aparelho.");
          cfgSeg();
        },
        {
          ok: "Desligar",
          info: "O Face ID está ligado neste aparelho: o app pede ao abrir e depois de 20 minutos sem uso.",
        },
      );
    if (!(await bioPode())) {
      toast("Este aparelho não tem Face ID, Touch ID ou digital disponível para sites.");
      return;
    }
    try {
      await bioCriar();
      toast("Face ID ligado. O app pede ao abrir e depois de 20 minutos sem uso.");
      cfgSeg();
    } catch (e) {
      toast("Não consegui ligar o Face ID" + (e && e.name === "NotAllowedError" ? ": cancelado." : "."));
    }
  };
  // Configurações › Segurança: mostra o que está ligado
  function cfgSeg() {
    const b = $("#bBio");
    if (b) b.textContent = bioSalvo() ? "Face ID: ligado" : "Ligar Face ID";
    const p = $("#bPin");
    if (p) p.textContent = pinSalvo() ? "Senha: ligada" : "Criar senha";
  }
  cfgSeg();
  $("#bPin").onclick = () => {
    const tem = !!pinSalvo();
    form(
      tem ? "Senha do app" : "Criar senha do app",
      [
        ...(tem ? [{ k: "atual", label: "Senha atual", type: "text" }] : []),
        {
          k: "nova",
          label: tem
            ? "Nova senha (4 números) — deixe vazio para remover"
            : "Senha (4 números)",
          type: "text",
        },
        { k: "rep", label: "Repita a nova senha", type: "text" },
      ],
      async (o) => {
        if (tem && (await pinHash(o.atual)) !== pinSalvo()) {
          toast("Senha atual errada.");
          return;
        }
        if (!o.nova && tem) {
          try {
            localStorage.removeItem("fpsa_pin");
          } catch {}
          toast("Senha removida deste aparelho.");
          cfgSeg();
          return;
        }
        if (!/^\d{4}$/.test(o.nova)) {
          toast("Use exatamente 4 números.");
          return;
        }
        if (o.nova !== o.rep) {
          toast("As senhas não conferem.");
          return;
        }
        try {
          localStorage.setItem("fpsa_pin", await pinHash(o.nova));
        } catch {}
        toast("Senha criada. O app pede ao abrir e depois de 20 minutos sem uso.");
        cfgSeg();
      },
      {
        info: "Fica só neste aparelho. Se esquecer, dá para tirar a senha com a chave de acesso.",
      },
    );
    setTimeout(
      () =>
        document.querySelectorAll("#dlg input").forEach((i) => {
          i.inputMode = "numeric";
          i.maxLength = 4;
          i.type = "password";
          i.autocomplete = "off";
        }),
      40,
    );
  };

  /* ---------- desfazer várias ações + histórico de alterações (auditoria) ---------- */
  function desfazerAte(n) {
    if (!n || n > undo.length) return;
    window.__mxMut = Date.now();
    const msgs = undoMsg.slice(-n).reverse();
    S = norm(JSON.parse(undo[undo.length - n]));
    undo.splice(-n);
    undoMsg.splice(-n);
    pend.push(`Desfeito (${n}): ` + msgs.join(" · "));
    render();
    queue();
    toast(n === 1 ? "Desfeito: " + msgs[0] : `${n} ações desfeitas`);
    $("#bUndo").disabled = !undo.length;
  }
  const quando = (t) => {
    const d = Date.now() - t;
    if (d < 60000) return "agora";
    if (d < 3600000) return Math.round(d / 60000) + " min atrás";
    if (d < 86400000) return Math.round(d / 3600000) + " h atrás";
    return fdt(t);
  };
  async function abrirHistorico() {
    const sess = undoMsg
      .map((m, i) => [String(undoMsg.length - i), m])
      .reverse();
    const lista = sess.length
      ? `<div class="hlist">${sess
          .map(
            ([n, m], i) =>
              `<div class="hl-i"><span><b>${esc(m)}</b><small>${i === 0 ? "última ação" : i + 1 + "ª mais recente"}</small></span><button type="button" class="sm" data-desf="${n}">${i === 0 ? "Desfazer" : "Voltar até aqui"}</button></div>`,
          )
          .join("")}</div>`
      : '<p class="note">Nenhuma ação para desfazer nesta sessão.</p>';
    const top =
      `<h4 class="hl-t">Desfazer (esta sessão)</h4>${lista}` +
      (FB
        ? `<h4 class="hl-t">Quem mudou o quê (todos os aparelhos)</h4><div class="hlist" id="logL"><div class="sk sk-l"></div><div class="sk sk-l"></div><div class="sk sk-l"></div></div>`
        : "");
    form("Histórico de alterações", [], () => {}, { top, ok: "Fechar" });
    $("#dlg").querySelectorAll("[data-desf]").forEach(
      (b) =>
        (b.onclick = () => {
          $("#ov").classList.remove("on");
          desfazerAte(+b.dataset.desf);
        }),
    );
    if (!FB) return;
    try {
      const L = await Nuvem.listarLog(60);
      const el = $("#logL");
      if (!el) return;
      el.innerHTML = L.length
        ? L.map(
            (x) =>
              `<details class="hl-i log"><summary><span><b>${esc((x.msgs || []).join(" · ") || "Alteração")}</b><small>${esc(quando(x.t))} · ${esc((x.quem || "").split("@")[0])} · v${x.versao}</small></span></summary>${
                (x.mud || []).length
                  ? `<ul>${x.mud
                      .map(
                        (m) =>
                          `<li><code>${esc(m.p)}</code> ${m.a == null ? "" : `<s>${esc(m.a)}</s> → `}${m.d == null ? "<i>removido</i>" : esc(m.d)}</li>`,
                      )
                      .join("")}</ul>`
                  : '<p class="note">Sem detalhes.</p>'
              }</details>`,
          ).join("")
        : '<p class="note">Ainda não há alterações registradas.</p>';
    } catch (e) {
      $("#logL") &&
        ($("#logL").innerHTML = `<p class="note">Não consegui ler o histórico: ${esc((e && e.message) || "erro")}</p>`);
    }
  }
  $("#bLog").onclick = abrirHistorico;
  // segurar o botão Desfazer (ou clique direito) abre a lista
  {
    const b = $("#bUndo");
    let t = 0;
    b.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      abrirHistorico();
    });
    b.addEventListener("pointerdown", () => {
      t = setTimeout(() => {
        t = -1;
        navigator.vibrate && navigator.vibrate(15);
        abrirHistorico();
      }, 550);
    });
    ["pointerup", "pointerleave", "pointercancel"].forEach((ev) =>
      b.addEventListener(ev, () => t > 0 && clearTimeout(t)),
    );
    b.addEventListener(
      "click",
      (e) => {
        if (t === -1) {
          e.stopImmediatePropagation();
          e.preventDefault();
          t = 0;
        }
      },
      true,
    );
    b.title = "Desfazer (segure para ver o histórico)";
  }

  // virou o dia com o app aberto: atrasos, multa e mora se atualizam sozinhos
  {
    let dia = today();
    setInterval(() => {
      if (today() !== dia) {
        dia = today();
        S && render();
      }
    }, 60000);
  }

  /* ---------- notificações push ---------- */
  function pushUi() {
    const b = $("#bPush");
    if (!b) return;
    b.textContent =
      FB && Nuvem.pushAtivo() ? "Notificações: ligadas" : "Ativar notificações";
  }
  $("#bPush").onclick = async () => {
    const m = $("#pushMsg");
    if (!FB) {
      m.textContent = "As notificações funcionam com o login Google (Firebase).";
      return;
    }
    if (Nuvem.pushAtivo()) {
      await Nuvem.desativarPush();
      m.textContent = "Notificações desligadas neste aparelho.";
      pushUi();
      return;
    }
    m.textContent = "Pedindo permissão…";
    try {
      await Nuvem.ativarPush();
      m.textContent =
        "Pronto! Às 7h você recebe aqui as parcelas AlenPay do dia e as atrasadas (o e-mail continua).";
    } catch (e) {
      m.textContent = (e && e.message) || "Não deu certo.";
    }
    pushUi();
  };
  pushUi();
  if (!FB) ["#bSair", "#bPush"].forEach((x) => $(x) && ($(x).hidden = true));

  /* ---------- juros: um toque = recebi ---------- */
  $("#segJm").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    jmF = b.dataset.f;
    [...$("#segJm").children].forEach((x) => x.classList.toggle("on", x === b));
    S && renderCal();
  };
  document.addEventListener(
    "click",
    (e) => {
      const b = e.target.closest('[data-a="jrRec"]');
      if (!b || !S) return;
      e.stopPropagation();
      const src = b.dataset.s,
        id = b.dataset.id,
        k = b.dataset.k,
        [yy, mm] = k.split("-").map(Number);
      if (src === "j") {
        const E = S.emprestimos.find((x) => x.id === id),
          ev = E && dueOn(E, yy, mm - 1);
        if (!ev) return;
        mutate(
          `Juros de ${E.quem} (${kLabel(k)}) recebido: ${brl(ev.valor)}`,
          (s) => {
            const x = s.emprestimos.find((y) => y.id === id);
            x.pagos = x.pagos || {};
            x.pagos[k] = ev.valor;
            s.conta.saldo += ev.valor;
            s.recebimentos.unshift({
              id,
              key: k,
              quem: x.quem,
              valor: ev.valor,
              em: today(),
            });
            s.recebimentos = s.recebimentos.slice(0, 2000);
          },
        );
      } else {
        const L = S.lanc.find((x) => x.id === id),
          o = L && lancOcc(L, yy, mm - 1);
        if (!o) return;
        mutate(`${L.desc} (${kLabel(k)}) recebido: ${brl(o.valor)}`, (s) =>
          applyPay(s, id, k, o.valor),
        );
      }
    },
    true,
  );

  /* ---------- busca geral ---------- */
  function buscaAbrir() {
    const d = $("#dlg");
    d.innerHTML = `<h3>Buscar</h3><input id="bq" placeholder="Pessoa, compra, empréstimo, lançamento…" autocomplete="off"><div id="bres" style="margin-top:10px;max-height:60vh;overflow:auto"></div><div class="ft"><button type="button" id="dX">Fechar</button></div>`;
    d.onsubmit = (e) => e.preventDefault();
    $("#dX").onclick = () => $("#ov").classList.remove("on");
    $("#ov").classList.add("on");
    const q = $("#bq");
    q.oninput = () => buscaRes(q.value);
    setTimeout(() => q.focus(), 30);
    buscaRes("");
  }
  let bHits = [];
  function buscaRes(t) {
    t = t.trim().toLowerCase();
    const r = [];
    if (t.length < 2) {
      $("#bres").innerHTML = '<p class="empty">Digite pelo menos 2 letras.</p>';
      return;
    }
    const has = (s) =>
      String(s || "")
        .toLowerCase()
        .includes(t);
    S.emprestimos
      .filter((e) => !e.encerrado && (has(e.quem) || has(e.nota)))
      .forEach((e) =>
        r.push({
          tp: "Empréstimo",
          tit: e.quem,
          sub: brl(e.valor) + (e.nota ? " · " + e.nota : ""),
          go: () => {
            setView("p");
            $("#fEmp").value = e.quem;
            render();
            window.ptab && ptab("emprestimos");
            $("#emprestimos").scrollIntoView({ behavior: "smooth" });
          },
        }),
      );
    S.investimentos
      .filter((x) => has(x.nome) || has(x.nota))
      .forEach((x) =>
        r.push({
          tp: "Investimento",
          tit: x.nome,
          sub: brl((+x.patrick || 0) + (+x.juros || 0)),
          go: () => {
            setView("p");
            window.ptab && ptab("investimentos");
            $("#investimentos").scrollIntoView({ behavior: "smooth" });
          },
        }),
      );
    if (S.cartao) {
      const ps = [
        ...new Set(S.cartao.itens.map((i) => i.pessoa).filter((p) => has(p))),
      ];
      ps.forEach((p) => {
        const v = itensMes(S.cartao.ref)
          .filter((i) => i.pessoa === p)
          .reduce((a, i) => a + (+i.valor || 0), 0);
        r.push({
          tp: "Cartão · pessoa",
          tit: p,
          sub: brl(v) + " em " + kLabel(S.cartao.ref),
          go: () => {
            setView("c");
            ctOff = 0;
            $("#fCt").value = "";
            renderCart();
            $("#ctPes").value = p;
            renderCart();
          },
        });
      });
      S.cartao.itens
        .filter((i) => has(i.desc))
        .forEach((i) =>
          r.push({
            tp: "Cartão · compra",
            tit: i.desc,
            sub:
              (i.pessoa || "—") +
              " · " +
              brl(i.valor) +
              " · " +
              (i.pn > 1 ? i.pa + "/" + i.pn : "única"),
            go: () => {
              setView("c");
              ctOff = 0;
              $("#ctPes").value = "";
              $("#fCt").value = i.desc;
              renderCart();
            },
          }),
        );
    }
    const vistos = new Set();
    S.lanc
      .filter((l) => has(l.desc) && !l.h)
      .sort((a, b) => b.data.localeCompare(a.data))
      .forEach((l) => {
        if (vistos.has(l.desc)) return;
        vistos.add(l.desc);
        r.push({
          tp: "Negócios",
          tit: l.desc,
          sub:
            brl(l.valor) +
            " · " +
            (l.rec === "fixo"
              ? "fixo"
              : l.rec === "parc"
                ? "parcelado"
                : fdate(l.data)),
          go: () => {
            setView("n");
            const ref =
              l.rec === "unica" || !l.rec
                ? l.data
                : today() > l.data
                  ? today()
                  : l.data;
            calY = +ref.slice(0, 4);
            calM = +ref.slice(5, 7) - 1;
            $("#fN").value = l.desc;
            renderCal();
            calOpen(true);
          },
        });
      });
    bHits = r.slice(0, 40);
    $("#bres").innerHTML =
      bHits
        .map(
          (x, i) =>
            `<button type="button" class="bhit" data-i="${i}"><small>${esc(x.tp)}</small><b>${esc(x.tit)}</b><span>${esc(x.sub)}</span></button>`,
        )
        .join("") || '<p class="empty">Nada encontrado.</p>';
    $("#bres").onclick = (e) => {
      const b = e.target.closest(".bhit");
      if (!b) return;
      $("#ov").classList.remove("on");
      bHits[+b.dataset.i].go();
    };
  }
  $("#bBusca").onclick = () => need() && buscaAbrir();

  /* ---------- restaurar backup ---------- */
  $("#bRest").onclick = async () => {
    if (!need()) return;
    if (!REMOTE && !FB) {
      toast("Restaurar funciona pelo app novo (GitHub).");
      return;
    }
    const m = $("#driveMsg");
    m.textContent = "Buscando backups…";
    try {
      const L = await api("listarBackups");
      m.textContent = "";
      if (!L.length) {
        toast("Nenhum backup encontrado.");
        return;
      }
      form(
        "Restaurar backup",
        [
          {
            k: "id",
            label: "Escolha o backup (o mais recente primeiro)",
            type: "radio",
            value: L[0].id,
            options: L.map((b) => [
              b.id,
              b.quando,
              b.nome + " · " + Math.round(b.tam / 1024) + " KB",
            ]),
          },
        ],
        (o) => {
          form(
            "Confirmar restauração",
            [],
            async () => {
              m.textContent = "Restaurando…";
              try {
                const r = await api("restaurar", o.id);
                S = norm(JSON.parse(r.data));
                ver = r.versao;
                undo = [];
                undoMsg = [];
                $("#bUndo").disabled = true;
                cache();
                render();
                m.textContent =
                  "Backup restaurado. O estado de antes foi guardado como um backup novo.";
                toast("Backup restaurado");
              } catch (e) {
                m.textContent =
                  "Não consegui restaurar: " + ((e && e.message) || "erro");
              }
            },
            {
              ok: "Restaurar",
              info: "Os dados atuais serão trocados pelos do backup escolhido. Antes disso, o app guarda uma cópia do estado atual, então dá para voltar.",
            },
          );
        },
        { ok: "Continuar" },
      );
    } catch (e) {
      m.textContent =
        "Não consegui listar os backups: " +
        ((e && e.message) || "erro") +
        ". A API precisa estar na versão nova.";
    }
  };

  /* ---------- configurações: datas de cobrança (antes fixas no código) ---------- */
  function cfgInfo() {
    const el = $("#cfgDatas");
    if (!el || !S) return;
    const c = cfg();
    el.innerHTML = `<div class="kv"><span>Juros mensais começam em</span><b>${kLong(c.jurosDesde)}</b></div><div class="kv"><span>Procurar atrasos desde</span><b>${kLong(c.atrasosDesde)}</b></div>`;
  }
  const bCfg = $("#bCfgDatas");
  if (bCfg)
    bCfg.onclick = () =>
      need() &&
      form(
        "Datas de cobrança",
        [
          {
            k: "j",
            label: "Juros mensais começam a ser cobrados em",
            type: "month",
            value: cfg().jurosDesde,
            req: 1,
          },
          {
            k: "a",
            label: "Procurar lançamentos atrasados a partir de",
            type: "month",
            value: cfg().atrasosDesde,
            req: 1,
          },
        ],
        (o) => {
          const ok = (v) => /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
          if (!ok(o.j) || !ok(o.a)) {
            toast("Use o formato AAAA-MM, por exemplo 2027-01.");
            return;
          }
          mutate(
            `Datas de cobrança: juros desde ${kLabel(o.j)}, atrasos desde ${kLabel(o.a)}`,
            (s) => (s.cfg = { ...s.cfg, jurosDesde: o.j, atrasosDesde: o.a }),
          );
        },
        {
          info: "Antes essas datas ficavam fixas no código. Empréstimos feitos antes do primeiro mês só cobram juros a partir dele.",
        },
      );

  /* ---------- exportar CSV (mês ou ano) para planilha e Imposto de Renda ---------- */
  function linhasMes(y, m) {
    const t = today(),
      sit = (x) =>
        x.pago ? "pago" : x.date < t ? "não pago" : x.date === t ? "vence hoje" : "a vencer";
    return occMonth(y, m)
      .filter((x) => x.src !== "v")
      .map((x) => [
        fdate(x.date),
        x.tipo === "d" ? "Despesa" : x.tipo === "j" ? "Juros" : "Receita",
        x.desc,
        x.cat || "",
        x.tag || "",
        (x.tipo === "d" ? -1 : 1) * (+x.valor || 0),
        sit(x),
      ]);
  }
  function baixarCsv(nome, linhas) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([FC.csv(linhas)], { type: "text/csv;charset=utf-8" }),
    );
    a.download = nome;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function exportarCsv() {
    if (!need()) return;
    const anos = [
      ...new Set([
        calY,
        new Date().getFullYear(),
        ...S.lanc.map((l) => +String(l.data).slice(0, 4)).filter(Boolean),
      ]),
    ].sort((a, b) => b - a);
    form(
      "Exportar lançamentos (CSV)",
      [
        {
          k: "p",
          label: "Período",
          type: "radio",
          value: "mes",
          options: [
            ["mes", `${MES[calM]} ${calY}`, "o mês aberto em Negócios"],
            ["ano", "Ano inteiro", "um arquivo com os 12 meses, bom para o IR"],
          ],
        },
        {
          k: "a",
          label: "Ano (se escolher ano inteiro)",
          type: "select",
          value: String(calY),
          options: anos.map((y) => [String(y), String(y)]),
        },
      ],
      (o) => {
        const cab = ["Data", "Tipo", "Descrição", "Categoria", "Parcela", "Valor", "Situação"];
        if (o.p === "ano") {
          const y = +o.a,
            L = [];
          for (let m = 0; m < 12; m++) L.push(...linhasMes(y, m));
          baixarCsv(`financeiro-psa-${y}.csv`, [cab, ...L]);
          toast(`CSV de ${y} baixado: ${L.length} linhas.`);
        } else {
          const L = linhasMes(calY, calM);
          baixarCsv(`financeiro-psa-${ymk(calY, calM)}.csv`, [cab, ...L]);
          toast(`CSV de ${MES[calM].toLowerCase()} baixado: ${L.length} linhas.`);
        }
      },
      {
        ok: "Baixar",
        info: "Abre no Excel, Google Planilhas ou Numbers. Despesas saem com valor negativo.",
      },
    );
  }
  ["#bCsv", "#bCsv2"].forEach((s) => $(s) && ($(s).onclick = exportarCsv));

  /* ---------- backup ---------- */
  $("#bCopy").onclick = async () => {
    if (!need()) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(S, null, 2));
      toast("Dados copiados.");
    } catch {
      toast("Não foi possível copiar aqui.");
    }
  };
  $("#fImp").onchange = (e) => {
    const f = e.target.files[0];
    if (!f) return;
    f.text()
      .then((t) => {
        const d = JSON.parse(t);
        if (!d || typeof d !== "object") throw 0;
        // aceita também o formato antigo do Gemini
        if (d.balancoCA && !d.ca) {
          d.ca = d.balancoCA;
          d.investimentos = (d.investimentos || []).map((x) => ({
            ...x,
            tipo: x.isCdb ? "cdb" : "imovel",
          }));
          d.aportado =
            (d.investimentos || []).reduce((s, x) => s + (+x.patrick || 0), 0) +
            (d.emprestimos || []).reduce((s, x) => s + (+x.valor || 0), 0) +
            (+d.banco || 0);
        }
        if (!S) S = norm({});
        mutate("Dados importados de arquivo JSON", (s) =>
          Object.assign(s, norm(d)),
        );
      })
      .catch(() => toast("Arquivo JSON inválido."));
    e.target.value = "";
  };
  $("#bDrive").onclick = async () => {
    if (!need()) return;
    const m = $("#driveMsg");
    if (!ONLINE) {
      m.textContent = "Configure a conexão primeiro.";
      return;
    }
    m.textContent = "Criando backup…";
    try {
      const n = await api("backup");
      info.ultimoBackup = Date.now();
      render();
      m.textContent = FB
        ? `Backup criado na nuvem: ${n}`
        : `Backup criado na pasta Financeiro PSA › Backups: ${n}`;
    } catch (e) {
      m.textContent =
        "Não foi possível fazer o backup: " + ((e && e.message) || "erro");
    }
  };
  $("#bBaixar").onclick = () => {
    if (!need()) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(S, null, 2)], { type: "application/json" }),
    );
    a.download = "financeiro-psa-" + today() + ".json";
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  /* ---------- Google Drive (Apps Script) ---------- */
  function semear() {
    S.semeadoNegocios = true;
  }
  async function carregar() {
    const r = await api("carregar");
    if (r.vazio) return migrar();
    ver = r.versao;
    info = r;
    if (r.pasta) {
      $("#lPasta").href = r.pasta;
      $("#lPasta").hidden = false;
    }
    const raw = JSON.parse(r.data);
    S = norm(raw);
    undo = [];
    undoMsg = [];
    if (!raw.semeadoNegocios) semear();
    if (!S.cartao) {
      semearCartao();
      queue();
    }
    if (virarMes()) queue();
    if (autoSant()) queue();
    const sd = mergeSeed();
    $("#bUndo").disabled = true;
    cache();
    render();
    status("ok", FB ? "Sincronizado" : "Sincronizado com o Drive");
    if (sd) queue();
  }
  /* ---------- primeira vez no Firebase: traz os dados do Drive ---------- */
  async function migrar() {
    let base = null,
      origem = "";
    const tenta = async () => {
      try {
        const d = await apiDrive("carregar");
        base = JSON.parse(d.data);
        origem = "Google Drive";
      } catch {}
    };
    if (temDrive) await tenta();
    if (!base) {
      status("err", "Nuvem vazia");
      form(
        "Trazer seus dados para o Firebase",
        [
          {
            k: "key",
            label: "Chave de acesso do Drive (a mesma de antes)",
            type: "text",
            value: CFG.key,
          },
        ],
        async (o) => {
          try {
            if (o.key.trim()) localStorage.setItem("fpsa_api_key", o.key.trim());
          } catch {}
          await tenta();
          if (!base) {
            toast("Não consegui ler o Drive com essa chave.");
            setTimeout(migrar, 600);
            return;
          }
          await subir();
        },
        {
          ok: "Importar do Drive",
          info: "A nuvem nova ainda está vazia. Com a chave antiga eu copio tudo do arquivo financeiro-psa-db.json do Drive (o arquivo continua lá, intacto).",
        },
      );
      return;
    }
    await subir();
    async function subir() {
      status("busy", "Copiando do " + origem + "…");
      await Nuvem.salvar(JSON.stringify(norm(base)), 0, [
        "Dados trazidos do " + origem + " para o Firebase",
      ]);
      toast("Pronto! Seus dados agora estão no Firebase.");
      await carregar();
    }
  }

  /* ---------- tela de login (Google) ---------- */
  function pedirLogin(msg) {
    document.documentElement.classList.add("precisa-login");
    $("#login").hidden = false;
    $("#loginMsg").textContent = msg || Nuvem.erro || "";
    $("#bLogin").onclick = async () => {
      $("#loginMsg").textContent = "Abrindo o Google…";
      try {
        const u = await Nuvem.entrar();
        if (u) location.reload();
      } catch (e) {
        $("#loginMsg").textContent = (e && e.message) || "Não deu certo.";
      }
    };
  }
  if ($("#bSair"))
    $("#bSair").onclick = () =>
      form("Sair da conta", [], async () => {
        await Nuvem.sair();
        await Cache.apagar();
        location.reload();
      }, {
        ok: "Sair",
        info: "Este aparelho vai pedir o login Google de novo. Seus dados continuam na nuvem.",
      });

  if (FB)
    Nuvem.pronto.then((u) => {
      if (!u) return pedirLogin();
      $("#cfgConta") &&
        ($("#cfgConta").textContent =
          "Conectado como " + Nuvem.email + " · bloqueia após 20 min sem uso");
      iniciar();
    });
  else if (ONLINE) iniciar();
  async function iniciar() {
    try {
      const c = await Cache.ler();
      if (c) {
        S = norm(c);
        render();
        status("busy", "Atualizando…");
      }
    } catch {}
    carregar().catch((e) => {
      const m = (e && e.message) || "";
      if (FB && /permission|permiss/i.test(m)) {
        Nuvem.sair();
        pedirLogin("Esta conta Google não tem acesso ao AlenBank. Entre com a conta do Patrick.");
        return;
      }
      if (!FB && /chave/i.test(m)) {
        status("err", "Chave inválida");
        conectar();
        return;
      }
      status(
        "err",
        S ? "Offline — mostrando a última cópia" : "Não carregou da " + ONDE,
      );
      if (!S)
        $("#hSub").textContent =
          `Erro ao ler ${FB ? "a nuvem" : "o Drive"}: ` +
          m +
          ". Verifique a internet e abra de novo.";
    });
    // outro aparelho alterou? confere a cada 30 s com a página visível
    setInterval(async () => {
      if (document.hidden || saving || timer) return;
      // virou o dia 05 com o app aberto? troca a previsão pelo valor exato
      if (S && autoSant()) {
        render();
        queue();
        return;
      }
      if (FB) return; // no Firebase o aviso chega na hora (escutar)
      try {
        const v = await api("versao");
        if (v !== ver && !saving && !timer) await carregar();
      } catch {}
    }, 30000);
    // outro aparelho salvou: recarrega na hora
    if (FB)
      Nuvem.escutar((v) => {
        if (v !== ver && !saving && !timer) carregar().catch(() => {});
      });
    document.addEventListener("visibilitychange", () => {
      if (!FB && !document.hidden && !saving && !timer)
        api("versao")
          .then((v) => {
            if (v !== ver) carregar();
          })
          .catch(() => {});
    });
  }
  if (!ONLINE) (async () => {
    try {
      const c = await Cache.ler();
      if (c) {
        S = norm(c);
        if (!S.cartao) semearCartao();
        virarMes();
        autoSant();
        render();
      }
    } catch {}
    status("err", "Não conectado");
    $("#hSub").textContent =
      "Toque em Conectar para ligar o app à sua base no Drive.";
    // abre o "Conectar" sozinho só na primeira vez neste aparelho;
    // depois fica só o selo "Não conectado" no topo (toque nele para conectar)
    let viu = false;
    try {
      viu = localStorage.getItem("fpsa_conectar_visto") === "1";
      localStorage.setItem("fpsa_conectar_visto", "1");
    } catch {}
    if (!viu) setTimeout(conectar, 300);
  })();
}
