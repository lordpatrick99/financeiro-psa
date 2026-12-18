/* AlenBank · interface (design system em JS)
 * Junta o que antes eram 4 arquivos: ui.js (sub-abas, sanfonas, Como funciona),
 * mx.js (movimento), moderno.js (menu ⋯ e botão +), premium.js (Configurações e teclado)
 * e o novo bloco do AlenBank 2.0 (olho, vibração, skeleton). Cada parte continua isolada. */

/* ===================================================================== js/ui.js (antigo) */
(() => {
  const $ = (s) => document.querySelector(s);
  /* ---------- sub-abas do Painel ---------- */
  const nav = $("#vPainel nav.scroll");
  if (nav) {
    const ids = [...nav.querySelectorAll("a")]
      .map((a) => a.getAttribute("href").slice(1))
      .filter((id) => document.getElementById(id));
    nav.classList.add("ptabs");
    nav.setAttribute("role", "tablist");
    nav.querySelectorAll("a").forEach((a) => a.setAttribute("role", "tab"));
    let cur = "";
    const ptab = (id, save = true) => {
      if (!ids.includes(id)) return;
      const prev = cur;
      cur = id;
      ids.forEach((x) => {
        const s = document.getElementById(x);
        s.classList.toggle("poff", x !== id);
        s.classList.toggle("pon", x === id);
      });
      nav.querySelectorAll("a").forEach((a) => {
        const on = a.getAttribute("href") === "#" + id;
        a.classList.toggle("on", on);
        a.setAttribute("aria-selected", on);
        if (on && a.scrollIntoView && nav.scrollWidth > nav.clientWidth)
          nav.scrollTo({ left: a.offsetLeft - 40, behavior: "smooth" });
      });
      if (save)
        try {
          localStorage.setItem("fpsa_ptab", id);
        } catch {}
      const s = document.getElementById(id);
      if (
        prev &&
        prev !== id &&
        !matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        const d = ids.indexOf(id) > ids.indexOf(prev) ? "f" : "b";
        s.classList.remove("mx-swap-f", "mx-swap-b", "mx-rv");
        void s.offsetWidth;
        s.classList.add("mx-swap-" + d, "mx-grow");
        setTimeout(() => s.classList.remove("mx-swap-" + d, "mx-grow"), 1200);
      }
    };
    window.ptab = ptab;
    nav.addEventListener("click", (e) => {
      const a = e.target.closest("a");
      if (!a) return;
      e.preventDefault();
      ptab(a.getAttribute("href").slice(1));
    });
    let ini = "";
    try {
      ini = localStorage.getItem("fpsa_ptab") || "";
    } catch {}
    const h = location.hash.slice(1);
    ptab(ids.includes(h) ? h : ids.includes(ini) ? ini : ids[0], false);
    addEventListener("hashchange", () => {
      const h = location.hash.slice(1);
      if (ids.includes(h)) ptab(h);
    });
  }

  /* ---------- sanfonas de largura total ---------- */
  ["#tgHist", "#tgHm", "#tgRk", "#tgAl", "#tgRec", "#tgGa", "#tgUc", "#tgGr"].forEach(
    (sel) => {
      const b = $(sel);
      if (!b) return;
      const sec = b.closest("section.card"),
        sh = b.closest(".sh");
      if (!sec || !sh || sh.parentElement !== sec) return;
      sec.classList.add("acc");
      const sync = () =>
        sec.classList.toggle(
          "is-open",
          b.getAttribute("aria-expanded") === "true",
        );
      sync();
      new MutationObserver(sync).observe(b, {
        attributes: true,
        attributeFilter: ["aria-expanded"],
      });
      sh.addEventListener("click", (e) => {
        if (e.target.closest("button,a,input,select,label,textarea")) return;
        b.click();
      });
    },
  );

  /* ---------- Como funciona ---------- */
  const HELP = {
    p: {
      t: "Painel",
      b: `<h4>Disponível</h4><p><b>Disponível = Total aportado − Dinheiro Patrick − Valor emprestado</b>, a mesma fórmula do Notion (antes se chamava “Saldo em banco”). Ele mostra o que está livre para usar.</p>
 <h4>Patrimônio total</h4><p><b>Patrimônio = Disponível + CDBs + Imóveis e obras + Emprestado</b>, contando também o que foi pago com Dinheiro Juros. Reposição fica de fora porque é gasto.</p>
 <h4>Indicadores de resultado</h4><p><b>Taxa média</b>: juros contratados por mês ÷ capital com juros. <b>Juros do mês</b>: quanto já entrou do previsto. <b>Em atraso</b>: juros vencidos e não pagos desde o mês configurado. <b>Concentração</b>: quanto do emprestado está com uma pessoa só.</p>
 <h4>Cartões do topo</h4><p>Cada cartão tem um <b>(i)</b>: passe o mouse ou toque nele para ver a explicação. O badge mostra a fatia do total (ou, em Juros financiando, quanto entra de juros por mês).</p>
 <h4>Minigráficos e períodos</h4><p>Cada cartão mostra a evolução do valor no período escolhido em <b>Hoje · 7D · 30D · 1A</b>, ao lado de Lançar no aportado: <b>verde</b> quando subiu, <b>vermelho</b> quando caiu, cinza quando ficou estável. O app guarda um ponto por dia no seu Drive; o histórico começa em 03/12/2026.</p>
 <h4>Dinheiro Patrick × Dinheiro Juros</h4><p><b>Dinheiro Patrick</b> sai do banco. <b>Dinheiro Juros</b> vem do rendimento dos empréstimos e não mexe no saldo.</p>
 <h4>Vencimentos dos empréstimos</h4><ul><li><b>Verde ✓</b>: juros do mês já pagos.</li><li><b>Âmbar</b>: vence hoje ou nos próximos 3 dias.</li><li><b>Vermelho</b>: já passou do dia e não foi pago.</li><li><b>Cinza</b>: ainda falta mais de 3 dias.</li></ul>
 <h4>Backup</h4><p>Cada alteração salva sozinha no arquivo financeiro-psa-db.json, na pasta Financeiro PSA do seu Drive. Um backup automático é criado no primeiro salvamento de cada dia.</p>`,
    },
    n: {
      t: "Negócios",
      b: `<h4>Caixa separado</h4><p>O caixa de Negócios é separado do Painel. Só os lançamentos ligados a um investimento (e os empréstimos) atualizam o Painel quando você marca como pago.</p>
 <h4>Vence hoje e Atrasados</h4><p>Ficam numa linha só. Quando há mais de um, toque em <b>Ver todos</b> para abrir a lista.</p>
 <h4>Linha do tempo</h4><p>O valor à direita de cada dia é o <b>acumulado do mês</b> até aquele dia: verde quando está positivo, vermelho quando está negativo. A linha forte marca <b>hoje</b>; o que vem depois dela é previsão.</p>
 <h4>Pagar e receber</h4><p>Toque no <b>○</b> para marcar como pago ou recebido. Toque no nome do lançamento para editar.</p>
 <h4>Seções de baixo</h4><p>Juros recebidos, Juros por cliente e Fixos e parcelados abrem e fecham tocando em qualquer parte do título.</p>`,
    },
    c: {
      t: "Cartão",
      b: `<h4>Quadros dos meses</h4><p>O mês aberto fica em destaque à esquerda. Os próximos meses aparecem resumidos: toque no título de um deles para abrir tudo.</p>
 <h4>Tudo editável</h4><p>Toque no valor ou no nome para mudar. <b>Patrick = Total − linhas abaixo dele.</b> A despesa <b>"Fatura Santander"</b> do mesmo mês na aba Negócios segue o quadro: <b>até o dia 05</b> ela mostra a previsão pelo <b>Máximo</b> (o Máximo inteiro, já com contas e gasolina dentro, nunca menos que o Patrick já lançado); <b>a partir do dia 05</b> passa ao valor exato da linha Patrick. Os próximos meses entram sozinhos com o Máximo herdado.</p>
 <h4>Termômetro do limite</h4><p>Patrick + contas comparado com o Máximo: <b>verde</b> até 70%, <b>amarelo</b> até 90%, <b>vermelho</b> acima disso.</p>
 <h4>Compras e pessoas</h4><p>Toque na etiqueta colorida de uma pessoa para ver só as compras dela; toque de novo para tirar o filtro. Em "Quanto cada um deve", toque no <b>○</b> para registrar o que a pessoa pagou (tudo ou uma parte).</p>
 <h4>Projeção</h4><p>Os próximos meses são calculados pelas parcelas que faltam de cada compra.</p>`,
    },
    a: {
      t: "AlenPay",
      b: `<h4>Simulador</h4><p>Escolha <b>Empréstimo</b> (Price ou SAC, com amortizações extras) ou <b>Cartão parcelado</b> (1x a 12x pela taxa média de mercado, editável). Nada é salvo enquanto você só simula.</p>
 <h4>Quanto o AlenBank ganha</h4><p>Os cartões do topo mostram os juros da operação, a taxa, quanto o mesmo dinheiro renderia no <b>CDI 100%</b> e o ganho acima dele. A taxa não muda com amortizações; o ganho em reais cai porque o dinheiro fica menos tempo emprestado.</p>
 <h4>Gráfico</h4><p>A linha do empréstimo soma o saldo que o cliente ainda deve com as parcelas já recebidas reaplicadas no CDI. As duas linhas partem do mesmo valor, então a diferença no fim é o ganho real acima do CDI (sem contar inadimplência).</p>
 <h4>Fechar contrato</h4><p>Atrela a simulação a um cliente cadastrado. O contrato guarda as parcelas, gera o PDF e passa a controlar os pagamentos: toque no <b>○</b> para registrar o recebimento (com multa e mora se estiver atrasado) e em <b>Quitar antecipado</b> para calcular o saldo com desconto dos juros futuros.</p>`,
    },
  };
  const bh = $("#bHelp");
  if (bh)
    bh.onclick = () => {
      const v = document.body.dataset.v || "p",
        H = HELP[v] || HELP.p,
        d = $("#dlg");
      d.innerHTML = `<h3>Como funciona · ${H.t}</h3><div class="help">${H.b}</div><div class="ft"><button type="button" class="pri" id="dX">Entendi</button></div>`;
      d.onsubmit = (e) => e.preventDefault();
      $("#dX").onclick = () => $("#ov").classList.remove("on");
      $("#toast").classList.remove("on");
      $("#ov").classList.add("on");
      setTimeout(() => $("#dX").focus(), 40);
    };
})();

/* ===================================================================== js/mx.js (antigo) */
(() => {
  const $ = (s) => document.querySelector(s),
    $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const mqRM = matchMedia("(prefers-reduced-motion: reduce)");
  const RM = () => mqRM.matches;
  const root = document.documentElement;
  const VT = !!document.startViewTransition;
  if (VT) root.classList.add("mx-vt");
  const once = (el, c, ms) => {
    if (!el || RM()) return;
    el.classList.remove(c);
    void el.offsetWidth;
    el.classList.add(c);
    clearTimeout(el["_t" + c]);
    el["_t" + c] = setTimeout(() => el.classList.remove(c), ms || 700);
  };

  /* ---------- indicador deslizante (abas + segmentos) ---------- */
  function slider(box) {
    if (!box || box._mx) return;
    box._mx = 1;
    box.classList.add("mx-sl");
    const ind = document.createElement("i");
    ind.className = "mx-ind mx-0";
    ind.setAttribute("aria-hidden", "true");
    box.append(ind);
    let raf = 0;
    const place = () => {
      raf = 0;
      if (!ind.isConnected) box.append(ind);
      const on = [...box.children].find(
        (x) => x.tagName === "BUTTON" && x.classList.contains("on"),
      );
      if (!on || !on.offsetWidth) {
        ind.classList.add("off");
        return;
      }
      ind.classList.remove("off");
      ind.style.width = on.offsetWidth + "px";
      ind.style.height = on.offsetHeight + "px";
      ind.style.transform = `translate(${on.offsetLeft}px,${on.offsetTop}px)`;
      if (ind.classList.contains("mx-0"))
        requestAnimationFrame(() =>
          requestAnimationFrame(() => ind.classList.remove("mx-0")),
        );
    };
    const q = () => {
      if (!raf) raf = requestAnimationFrame(place);
    };
    new MutationObserver(q).observe(box, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["class", "hidden"],
    });
    if (window.ResizeObserver) new ResizeObserver(q).observe(box);
    addEventListener("resize", q);
    document.fonts && document.fonts.ready.then(q);
    q();
  }
  $$("#tabs, .seg").forEach(slider);

  /* ---------- troca de tela com direção ---------- */
  const ORD = { p: 0, n: 1, c: 2, a: 3 };
  const tabs = $("#tabs"),
    tabH = tabs && tabs.onclick;
  if (tabs && tabH) {
    tabs.onclick = (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      const cur = document.body.dataset.v,
        nx = b.dataset.v;
      if (!nx || cur === nx || RM()) {
        tabH.call(tabs, e);
        return;
      }
      const dir = (ORD[nx] ?? 0) > (ORD[cur] ?? 0) ? "f" : "b";
      root.dataset.mxDir = dir;
      const after = () => {
        const m = $$("main.wrap").find((x) => !x.hidden);
        growIn(m);
      };
      if (VT) {
        const t = document.startViewTransition(() => {
          tabH.call(tabs, e);
        });
        t.finished.finally(() => delete root.dataset.mxDir);
        t.updateCallbackDone.then(after);
      } else {
        tabH.call(tabs, e);
        const m = $$("main.wrap").find((x) => !x.hidden);
        if (m) {
          m.classList.remove("mx-in-f", "mx-in-b");
          void m.offsetWidth;
          m.classList.add("mx-in-" + dir);
          setTimeout(() => m.classList.remove("mx-in-" + dir), 500);
        }
        after();
      }
      if (innerWidth <= 700) scrollTo({ top: 0, behavior: "instant" });
    };
  }

  /* ---------- tema com revelação circular ---------- */
  const tb = $("#bTema"),
    temaH = tb && tb.onclick;
  if (tb && temaH) {
    tb.onclick = (e) => {
      // o botão de tema mora no menu ⋯: a revelação nasce do ⋯ quando ele está escondido
      let r = tb.getBoundingClientRect();
      if (!r.width && $("#bMais")) r = $("#bMais").getBoundingClientRect();
      root.style.setProperty("--mx-x", r.left + r.width / 2 + "px");
      root.style.setProperty("--mx-y", r.top + r.height / 2 + "px");
      if (VT && !RM()) {
        root.classList.add("mx-theme");
        const t = document.startViewTransition(() => temaH.call(tb, e));
        t.finished.finally(() => root.classList.remove("mx-theme"));
      } else temaH.call(tb, e);
      once(tb, "mx-flip", 520);
    };
  }

  /* ---------- saída animada para modal e toast ---------- */
  function exitAnim(el, ms) {
    if (!el) return;
    const cl = el.classList,
      add = cl.add.bind(cl),
      rem = cl.remove.bind(cl);
    let t = 0;
    cl.add = (...a) => {
      if (a.includes("on") && t) {
        clearTimeout(t);
        t = 0;
        rem("mx-closing");
      }
      return add(...a);
    };
    cl.remove = (...a) => {
      if (a.includes("on") && cl.contains("on") && !RM()) {
        const rest = a.filter((x) => x !== "on");
        if (rest.length) rem(...rest);
        rem("on");
        add("mx-closing");
        clearTimeout(t);
        t = setTimeout(() => {
          rem("mx-closing");
          t = 0;
        }, ms);
        return;
      }
      return rem(...a);
    };
  }
  exitAnim($("#ov"), 220);
  exitAnim($("#toast"), 270);

  /* campo inválido no formulário: tremida */
  const dlg = $("#dlg");
  if (dlg)
    dlg.addEventListener(
      "invalid",
      (e) => {
        const f = e.target.closest("label,.fl") || e.target;
        once(f, "mx-shake", 450);
      },
      true,
    );

  /* ---------- números que contam (Spinning counter / Number pop-in) ---------- */
  const BRL = (v) =>
    v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const parse = (t) => {
    t = (t || "").trim();
    if (!/^-?\s?R\$\s?-?[\d.]+,\d{2}$/.test(t.replace(/ /g, " "))) return null;
    const n = +t.replace(/[^\d,-]/g, "").replace(",", ".");
    return isNaN(n) ? null : n;
  };
  const last = new Map();
  function keyOf(el) {
    if (el.id) return el.id;
    const box = el.closest(".kp,.st5,.st3,#rkKpi,#ucKpi,.ind,.hpat");
    if (!box) return null;
    const card = el.closest(".kp>div,.st5>div,.st3>div,.ind>div,.hpat");
    const lab = card && card.querySelector("span");
    return (
      (box.id || box.className) +
      "|" +
      (lab ? lab.textContent.trim() : [...box.children].indexOf(card))
    );
  }
  function tween(el, from, to) {
    const k = keyOf(el);
    const dur = Math.min(1100, 500 + Math.log10(Math.abs(to - from) + 1) * 90);
    const t0 = performance.now();
    cancelAnimationFrame(el._mxR);
    const step = (now) => {
      const p = Math.min(1, (now - t0) / dur),
        e = 1 - Math.pow(2, -10 * p),
        v = p >= 1 ? to : from + (to - from) * e;
      const s = BRL(v);
      el._mxW = s;
      el.textContent = s;
      if (p < 1) el._mxR = requestAnimationFrame(step);
    };
    el._mxR = requestAnimationFrame(step);
  }
  function seeNum(el) {
    const t = el.textContent;
    if (el._mxW === t) return;
    const n = parse(t);
    const k = keyOf(el);
    if (n === null || !k) return;
    const prev = last.get(k);
    last.set(k, n);
    if (RM() || document.hidden) return;
    if (prev === undefined) {
      if (booting && Math.abs(n) > 0) tween(el, 0, n);
      return;
    }
    if (Math.abs(prev - n) < 0.005) return;
    tween(el, prev, n);
    once(el, "mx-bump", 650);
    once(el, n > prev ? "mx-up" : "mx-dn", 1000);
  }
  const NUMSEL = "#hAport,.kp b,.st5 b,.st3 b,.ind b,.hpat b";
  const numObs = new MutationObserver((ms) => {
    const set = new Set();
    ms.forEach((m) => {
      const t = m.target.nodeType === 3 ? m.target.parentElement : m.target;
      if (!t) return;
      if (t.matches && t.matches(NUMSEL)) set.add(t);
      m.addedNodes.forEach((n) => {
        if (n.nodeType !== 1) return;
        if (n.matches(NUMSEL)) set.add(n);
        n.querySelectorAll &&
          n.querySelectorAll(NUMSEL).forEach((x) => set.add(x));
      });
    });
    set.forEach(seeNum);
  });
  ["#hAport", "#kp", "#nStats", "#rkKpi", "#ucKpi", "#ind", "#hPat", "#ctKpi"].forEach((s) => {
    const el = $(s);
    if (el)
      numObs.observe(el, {
        childList: true,
        subtree: true,
        characterData: true,
      });
  });

  /* badge das abas */
  const badge = $("#tabBadge");
  let bPrev = badge ? badge.textContent : "";
  if (badge)
    new MutationObserver(() => {
      const t = badge.textContent;
      if (t && t !== bPrev) once(badge, "mx-bump", 600);
      bPrev = t;
    }).observe(badge, { childList: true, characterData: true, subtree: true });

  /* ---------- carregando → carregado ---------- */
  let booting = true;
  const hA = $("#hAport"),
    hS = $("#hSub");
  const loaded = () =>
    (hA && hA.textContent.trim() !== "—") ||
    (hS && !/^Carregando/.test(hS.textContent));
  if (!loaded()) {
    root.classList.add("mx-loading");
    const lo = new MutationObserver(() => {
      if (loaded()) {
        lo.disconnect();
        root.classList.remove("mx-loading");
        bootIn();
      }
    });
    [hA, hS].forEach(
      (x) =>
        x &&
        lo.observe(x, { childList: true, characterData: true, subtree: true }),
    );
    setTimeout(() => {
      if (root.classList.contains("mx-loading")) {
        root.classList.remove("mx-loading");
        bootIn();
      }
    }, 15000);
  } else bootIn();
  function bootIn() {
    if (RM()) {
      booting = false;
      return;
    }
    root.classList.add("mx-boot");
    growIn($("header.band"));
    setTimeout(() => {
      root.classList.remove("mx-boot");
      booting = false;
    }, 1400);
  }

  /* ---------- gráficos crescendo ---------- */
  function growIn(el) {
    if (!el || RM()) return;
    once(el, "mx-grow", 1500);
  }

  /* ---------- cartões entrando (scroll reveal com escalonamento) ---------- */
  if ("IntersectionObserver" in window && !RM()) {
    const io = new IntersectionObserver(
      (es) => {
        let i = 0;
        es.forEach((e) => {
          if (!e.isIntersecting) return;
          const c = e.target;
          io.unobserve(c);
          const d = Math.min(i++, 4) * 70;
          setTimeout(() => {
            c.classList.add("mx-rv-in");
            c.classList.remove("mx-rv");
            growIn(c);
            setTimeout(() => c.classList.remove("mx-rv-in"), 900);
          }, d);
        });
      },
      { rootMargin: "0px 0px -6% 0px", threshold: 0.04 },
    );
    $$("section.card").forEach((c) => {
      c.classList.add("mx-rv");
      io.observe(c);
    });
  }

  /* ---------- acordeões: abrir com animação ---------- */
  const OPEN = ["#histBox", "#hmBox", "#rkBox", "#recList", "#ucBox"];
  const accObs = new MutationObserver((ms) =>
    ms.forEach((m) => {
      const el = m.target;
      if (m.oldValue !== null && !el.hidden) {
        once(el, "mx-open", 520);
        growIn(el);
      }
    }),
  );
  OPEN.forEach((s) => {
    const el = $(s);
    if (el)
      accObs.observe(el, {
        attributes: true,
        attributeFilter: ["hidden"],
        attributeOldValue: true,
      });
  });
  const calx = $("#calx");
  if (calx)
    new MutationObserver((ms) =>
      ms.forEach((m) => {
        if (
          /closed/.test(m.oldValue || "") &&
          !calx.classList.contains("closed")
        )
          once(calx.querySelector(".calwrap"), "mx-open", 520);
      }),
    ).observe(calx, {
      attributes: true,
      attributeFilter: ["class"],
      attributeOldValue: true,
    });

  /* ---------- troca de mês com direção ---------- */
  function nav(btn, dir, targets) {
    const b = $(btn);
    if (!b) return;
    b.addEventListener("click", () => {
      if (RM()) return;
      const d = typeof dir === "function" ? dir() : dir;
      requestAnimationFrame(() =>
        targets.forEach((s) => {
          const el = $(s);
          if (el) {
            once(el, "mx-swap-" + d, 450);
            growIn(el);
          }
        }),
      );
    });
  }
  nav("#cPrev", "b", ["#cMes", "#cal", "#cList", "#nStats"]);
  nav("#cNext", "f", ["#cMes", "#cal", "#cList", "#nStats"]);
  nav("#cHoje", "f", ["#cMes", "#cal", "#cList"]);
  nav("#mbPrev", "b", ["#mbox"]);
  nav("#mbNext", "f", ["#mbox"]);
  nav("#mbHoje", "f", ["#mbox"]);
  nav("#rkPrev", "b", ["#rkKpi", "#rkBars", "#rkCols"]);
  nav("#ctPrev", "b", ["#ctMes", "#tCt", "#ppCt", "#prjCt", "#ctKpi"]);
  nav("#ctNext", "f", ["#ctMes", "#tCt", "#ppCt", "#prjCt", "#ctKpi"]);
  nav("#ctHoje", "f", ["#ctMes", "#tCt", "#ppCt", "#prjCt", "#ctKpi"]);

  /* ---------- novo (v23): ponto do status pulsa quando salva no Drive ---------- */
  const st = $("#st");
  if (st) {
    let antes = st.className;
    new MutationObserver(() => {
      const ok = st.classList.contains("ok");
      if (ok && !/\bok\b/.test(antes)) once(st, "mx-salvo", 900);
      antes = st.className;
    }).observe(st, { attributes: true, attributeFilter: ["class"] });
  }

  /* ---------- novo (v23): Configurações e indicadores entram com escalonamento ---------- */
  const cfgS = $("#cfg");
  if (cfgS)
    new MutationObserver((ms) =>
      ms.forEach((m) => {
        // só quando a gaveta acabou de abrir (o "on" acabou de entrar)
        const era = /\bon\b/.test(m.oldValue || ""),
          e = cfgS.classList.contains("on");
        if (e && !era) once(cfgS.querySelector(".sheet-b"), "mx-stag", 700);
      }),
    ).observe(cfgS, {
      attributes: true,
      attributeFilter: ["class"],
      attributeOldValue: true,
    });
  nav("#rkNext", "f", ["#rkKpi", "#rkBars", "#rkCols"]);

  /* ---------- pago / recebido: check + confete ---------- */
  const CORES = [
    "var(--s1)",
    "var(--s4)",
    "var(--pos)",
    "var(--ink)",
    "var(--s2)",
  ];
  function burst(x, y) {
    if (RM()) return;
    const w = document.createElement("div");
    w.className = "mx-burst";
    w.style.transform = `translate(${x}px,${y}px)`;
    document.body.append(w);
    const ring = document.createElement("div");
    ring.className = "mx-ring";
    Object.assign(ring.style, {
      left: x - 14 + "px",
      top: y - 14 + "px",
      width: "28px",
      height: "28px",
    });
    document.body.append(ring);
    ring.animate(
      [
        { transform: "scale(.6)", opacity: 0.9 },
        { transform: "scale(2.1)", opacity: 0 },
      ],
      { duration: 600, easing: "cubic-bezier(.22,1,.36,1)" },
    ).onfinish = () => ring.remove();
    for (let i = 0; i < 14; i++) {
      const p = document.createElement("i");
      p.style.background = CORES[i % CORES.length];
      if (i % 3 === 0) {
        p.style.borderRadius = "2px";
        p.style.width = "7px";
        p.style.height = "3px";
      }
      w.append(p);
      const a = (i / 14) * Math.PI * 2 + Math.random() * 0.4,
        r = 26 + Math.random() * 30;
      p.animate(
        [
          { transform: "translate(0,0) scale(1)", opacity: 1 },
          {
            transform: `translate(${Math.cos(a) * r}px,${Math.sin(a) * r + 10}px) rotate(${Math.random() * 360}deg) scale(.4)`,
            opacity: 0,
          },
        ],
        {
          duration: 650 + Math.random() * 250,
          easing: "cubic-bezier(.22,1,.36,1)",
          fill: "forwards",
        },
      );
    }
    setTimeout(() => w.remove(), 1000);
  }
  document.addEventListener(
    "click",
    (e) => {
      const b = e.target.closest(".pay,.pgb");
      if (!b) return;
      const was = b.classList.contains("on"),
        r = b.getBoundingClientRect(),
        id = b.dataset.id || b.dataset.p,
        a = b.dataset.a;
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          const sel = `[data-a="${a}"]${b.dataset.id ? `[data-id="${CSS.escape(b.dataset.id)}"]` : b.dataset.p ? `[data-p="${CSS.escape(b.dataset.p)}"]` : ""}`;
          const nb =
            (b.isConnected ? b : document.querySelector(sel)) ||
            document.querySelector(
              `.pay.on[data-id="${CSS.escape(id || "")}"]`,
            );
          const on = nb ? nb.classList.contains("on") : !was;
          if (!was && on) {
            burst(r.left + r.width / 2, r.top + r.height / 2);
            once(nb, "mx-ok", 600);
          } else if (!was && $("#ov").classList.contains("on"))
            pend = {
              sel: b.dataset.id
                ? `.pay[data-id="${CSS.escape(b.dataset.id)}"],.pgb[data-id="${CSS.escape(b.dataset.id)}"]`
                : sel,
              until: Date.now() + 60000,
            };
        }),
      );
    },
    true,
  );
  /* pagamento confirmado por formulário (ex.: Receber juros) */
  let pend = null;
  if (dlg)
    dlg.addEventListener("submit", () => {
      const p = pend;
      pend = null;
      if (!p || Date.now() > p.until) return;
      setTimeout(() => {
        const nb = document.querySelector(p.sel);
        if (nb && nb.classList.contains("on")) {
          const r = nb.getBoundingClientRect();
          burst(r.left + r.width / 2, r.top + r.height / 2);
          once(nb, "mx-ok", 600);
        }
      }, 60);
    });

  /* ---------- 3D tilt nos cartões de números ---------- */
  if (matchMedia("(hover:hover) and (pointer:fine)").matches) {
    document.addEventListener(
      "pointermove",
      (e) => {
        const c = e.target.closest && e.target.closest(".kp>div,.st5>div,.ind>div");
        if (!c || RM()) return;
        c.classList.add("mx-tilt");
        const r = c.getBoundingClientRect(),
          x = (e.clientX - r.left) / r.width - 0.5,
          y = (e.clientY - r.top) / r.height - 0.5;
        c.style.setProperty("--ry", (x * 7).toFixed(2) + "deg");
        c.style.setProperty("--rx", (-y * 7).toFixed(2) + "deg");
      },
      { passive: true },
    );
    document.addEventListener(
      "pointerout",
      (e) => {
        const c = e.target.closest && e.target.closest(".mx-tilt");
        if (c && !c.contains(e.relatedTarget)) {
          c.style.setProperty("--rx", "0deg");
          c.style.setProperty("--ry", "0deg");
        }
      },
      { passive: true },
    );
  }

  /* ---------- bloqueio: Drift Wall + cortina ao desbloquear ---------- */
  const lock = $("#lock");
  if (lock && !lock.querySelector(".mx-drift")) {
    let h = "";
    for (let r = 0; r < 2; r++)
      for (let i = 0; i < 10 * 9; i++) {
        const k = (i * 7 + 3) % 11 === 0,
          c = (i * 5) % 13 === 0 ? "s1" : (i * 3) % 17 === 0 ? "s4" : "";
        h += `<div class="t ${k ? "k" : ""} ${c}"></div>`;
      }
    const d = document.createElement("div");
    d.className = "mx-drift";
    d.setAttribute("aria-hidden", "true");
    d.innerHTML = `<div class="pl"><div class="mv">${h}</div></div>`;
    lock.prepend(d);
  }
  new MutationObserver((ms) =>
    ms.forEach((m) => {
      const was = /\blocked\b/.test(m.oldValue || ""),
        is = root.classList.contains("locked");
      if (was && !is && !RM()) {
        const c = document.createElement("div");
        c.className = "mx-curtain";
        document.body.append(c);
        setTimeout(() => c.remove(), 800);
        once(root, "mx-unlock", 850);
        setTimeout(() => growIn($("header.band")), 200);
      }
    }),
  ).observe(root, {
    attributes: true,
    attributeFilter: ["class"],
    attributeOldValue: true,
  });
})();

/* ===================================================================== js/moderno.js (antigo) */
// v20 · menu ⋯ do celular, botão + flutuante e estado "não conectado".
(() => {
  const $ = (s) => document.querySelector(s);
  const clicar = (sel) => {
    const b = $(sel);
    if (b && !b.disabled) b.click();
  };

  /* ---------- menu ⋯ ---------- */
  const bMais = $("#bMais");
  const menu = document.createElement("div");
  menu.className = "menu";
  menu.id = "menuMais";
  menu.hidden = true;
  menu.setAttribute("role", "menu");
  document.body.append(menu);
  const fecharMenu = () => {
    if (menu.hidden) return;
    menu.hidden = true;
    bMais.setAttribute("aria-expanded", "false");
  };
  const abrirMenu = () => {
    const fino = matchMedia("(hover:hover) and (pointer:fine)").matches,
      mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
    const und = $("#bUndo"),
      esc = document.documentElement.dataset.theme === "dark",
      st = $("#st");
    menu.innerHTML = `<button type="button" role="menuitem" data-m="undo"${und && und.disabled ? " disabled" : ""}>${IC.undo}<span>${und && !und.disabled && und.title.startsWith("Desfazer:") ? esc_(und.title) : "Desfazer"}</span>${fino ? `<kbd>${mac ? "⌘" : "Ctrl+"}Z</kbd>` : ""}</button>
<button type="button" role="menuitem" data-m="hist">${IC.undo}<span>Histórico de alterações<small>desfazer várias · quem mudou o quê</small></span></button>
<button type="button" role="menuitem" data-m="help">${IC.help}<span>Como funciona esta aba</span></button>
<button type="button" role="menuitem" data-m="tema">${esc ? IC.sun : IC.moon}<span>${esc ? "Tema claro" : "Tema escuro"}</span></button>
<hr>
<button type="button" role="menuitem" data-m="cfg">${IC.gear}<span>Configurações<small>Conta, Face ID, notificações, backup e exportar</small></span></button>
<hr><div class="st-l ${st ? st.className.replace("pill", "").trim() : ""}"><i></i><span>${esc_(st ? st.textContent.trim() : "")}</span></div>`;
    const r = bMais.getBoundingClientRect();
    menu.style.top = r.bottom + 8 + "px";
    menu.style.right = Math.max(8, innerWidth - r.right) + "px";
    menu.hidden = false;
    bMais.setAttribute("aria-expanded", "true");
    const f = menu.querySelector("button:not(:disabled)");
    f && f.focus();
  };
  const esc_ = (s) =>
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
  if (bMais) {
    bMais.addEventListener("click", (e) => {
      e.stopPropagation();
      menu.hidden ? abrirMenu() : fecharMenu();
    });
    menu.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-m]");
      if (!b) return;
      const m = b.dataset.m;
      fecharMenu();
      if (m === "undo") clicar("#bUndo");
      if (m === "help") clicar("#bHelp");
      if (m === "hist") clicar("#bLog");
      if (m === "tema") clicar("#bTema");
      if (m === "cfg" || m === "nuvem") window.abrirCfg && window.abrirCfg();
    });
    document.addEventListener("click", (e) => {
      if (!menu.hidden && !menu.contains(e.target)) fecharMenu();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") fecharMenu();
    });
    addEventListener("resize", fecharMenu);
    addEventListener("scroll", fecharMenu, { passive: true });
  }

  /* ---------- botão + flutuante: muda conforme a aba ---------- */
  // [seletor, ícone, classe, título, detalhe, abas onde é ação principal]
  const ACOES = [
    ["#bLanc", "wallet", "", "Lançar no aportado", "entra no Disponível", "p"],
    ["#bEmp", "hand", "e", "Empréstimo", "sai do Disponível", "p"],
    ["#bInv", "plus", "", "Investimento", "CDB, imóvel ou reposição", "p"],
    ["#nRec", "up", "r", "Receita", "aba Negócios", "n"],
    ["#nDesp", "down", "d", "Despesa", "aba Negócios", "n"],
    ["#nEmp", "hand", "e", "Empréstimo", "com juros mensais", "n"],
    ["#bCompra", "card", "", "Compra no cartão", "fatura do mês aberto", "c"],
    ["#apFechar", "hand", "e", "Fechar contrato", "da simulação atual", "a"],
    ["#apNovoCli", "plus", "", "Cliente", "cadastro AlenPay", "a"],
  ];
  const fab = document.createElement("button");
  fab.type = "button";
  fab.className = "fab";
  fab.id = "fab";
  fab.innerHTML = IC.plus;
  document.body.append(fab);
  const aba = () => document.body.dataset.v || "p";
  const doAba = () => ACOES.filter((a) => a[5] === aba() && $(a[0]));
  // rótulo acessível acompanha a aba (no Cartão o + já abre a compra)
  const rotFab = () => {
    const a = doAba();
    fab.setAttribute(
      "aria-label",
      a.length === 1 ? "Nova " + a[0][3].toLowerCase() : "Novo lançamento",
    );
  };
  new MutationObserver(rotFab).observe(document.body, {
    attributes: true,
    attributeFilter: ["data-v"],
  });
  rotFab();
  fab.onclick = () => {
    const d = $("#dlg"),
      ov = $("#ov");
    if (!d || !ov) return;
    const prim = doAba();
    if (prim.length === 1) return clicar(prim[0][0]);
    const outras = ACOES.filter(
      (a) =>
        a[5] !== aba() && $(a[0]) && !prim.some((p) => p[0] === a[0] || p[3] === a[3]),
    );
    const lista = [...prim, ...outras];
    const bt = (a, i) =>
      `<button type="button" class="${a[2]}" data-i="${i}">${IC[a[1]]}<span>${a[3]}<small>${a[4]}</small></span></button>`;
    d.innerHTML = `<h3>O que você quer lançar?</h3><div class="acts">${prim.map(bt).join("")}</div>${
      outras.length
        ? `<p class="acts-t">Outras telas</p><div class="acts acts-2">${outras.map((a, i) => bt(a, i + prim.length)).join("")}</div>`
        : ""
    }<div class="ft"><button type="button" id="fabX">Cancelar</button></div>`;
    d.onsubmit = (e) => e.preventDefault();
    d.querySelectorAll(".acts").forEach(
      (box) =>
        (box.onclick = (e) => {
          const b = e.target.closest("button[data-i]");
          if (!b) return;
          ov.classList.remove("on");
          const sel = lista[+b.dataset.i][0];
          setTimeout(() => clicar(sel), 30);
        }),
    );
    $("#fabX").onclick = () => ov.classList.remove("on");
    $("#toast").classList.remove("on");
    ov.classList.add("on");
    setTimeout(() => {
      const f = d.querySelector(".acts button");
      f && f.focus();
    }, 40);
  };

  /* ---------- não conectado: cartão com ação clara ---------- */
  const hS = $("#hSub");
  const naoCon = () => {
    const off =
      hS &&
      /Toque em Conectar/.test(hS.textContent) &&
      !($("#kp") && $("#kp").children.length);
    document.documentElement.classList.toggle("nao-conectado", !!off);
    let v = $("#vazioCon");
    if (off && !v) {
      v = document.createElement("div");
      v.className = "vazio";
      v.id = "vazioCon";
      v.innerHTML = `${IC.sync}<div><b>Conecte o app à sua base</b><p>Os dados ficam no arquivo financeiro-psa-db.json do seu Drive. Você só precisa da chave de acesso uma vez neste aparelho.</p><button type="button" class="pri" id="vazioBt">Conectar</button></div>`;
      hS.after(v);
      $("#vazioBt").onclick = () => clicar("#bConn");
    }
    if (!off && v) v.remove();
  };
  if (hS) {
    new MutationObserver(naoCon).observe(hS, {
      childList: true,
      characterData: true,
      subtree: true,
    });
    naoCon();
  }

  /* ---------- nova versão do app disponível ---------- */
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.addEventListener("message", (e) => {
      if (!e.data || e.data.tipo !== "nova-versao") return;
      if ($("#tNova")) return;
      const t = document.createElement("div");
      t.className = "toast";
      t.id = "tNova";
      t.setAttribute("role", "status");
      t.innerHTML =
        '<span>Nova versão do app disponível.</span><button type="button">Atualizar</button>';
      t.querySelector("button").onclick = () => location.reload();
      document.body.append(t);
      requestAnimationFrame(() => t.classList.add("on"));
    });
  }
})();

/* ===================================================================== js/premium.js (antigo) */
/* Financeiro PSA · v23: Configurações em gaveta, abas acessíveis pelo teclado
 * e pequenos ajustes de navegação. Sem bibliotecas. */
(() => {
  const $ = (s) => document.querySelector(s);
  const RM = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- Configurações (Drive, backup, senha, datas, exportar) ---------- */
  const sh = $("#cfg"),
    ov = $("#cfgOv");
  let volta = null,
    tFecha = 0;
  function abrirCfg() {
    if (!sh || !ov) return;
    clearTimeout(tFecha);
    volta = document.activeElement;
    sh.hidden = ov.hidden = false;
    void sh.offsetWidth; // aplica o estado inicial antes de animar
    sh.classList.add("on");
    ov.classList.add("on");
    document.documentElement.style.overflow = "hidden";
    setTimeout(() => $("#cfgX") && $("#cfgX").focus(), 30);
  }
  function fecharCfg() {
    if (!sh || sh.hidden) return;
    sh.classList.remove("on");
    ov.classList.remove("on");
    document.documentElement.style.overflow = "";
    tFecha = setTimeout(
      () => {
        sh.hidden = ov.hidden = true;
      },
      RM() ? 0 : 230,
    );
    volta && volta.focus && volta.focus();
  }
  window.abrirCfg = abrirCfg;
  if (sh) {
    $("#cfgX").onclick = fecharCfg;
    ov.onclick = fecharCfg;
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !sh.hidden && !$("#ov").classList.contains("on"))
        fecharCfg();
    });
    // arrastar a folha para baixo fecha (celular)
    let y0 = null,
      dy = 0;
    const h = sh.querySelector(".sheet-h");
    h.addEventListener("pointerdown", (e) => {
      if (innerWidth > 700) return;
      y0 = e.clientY;
      dy = 0;
      h.setPointerCapture(e.pointerId);
      sh.style.transition = "none";
    });
    h.addEventListener("pointermove", (e) => {
      if (y0 === null) return;
      dy = Math.max(0, e.clientY - y0);
      sh.style.transform = `translateY(${dy}px)`;
    });
    const solta = () => {
      if (y0 === null) return;
      y0 = null;
      sh.style.transition = "";
      sh.style.transform = "";
      if (dy > 90) fecharCfg();
    };
    h.addEventListener("pointerup", solta);
    h.addEventListener("pointercancel", solta);
  }
  // o link antigo #nuvem (ex.: favoritos) abre a gaveta
  if (location.hash === "#nuvem") setTimeout(abrirCfg, 300);

  /* ---------- trocar de tela no celular volta ao topo ---------- */
  const tabs = $("#tabs");
  if (tabs)
    tabs.addEventListener("click", (e) => {
      if (e.target.closest("button") && innerWidth <= 700)
        scrollTo({ top: 0, behavior: "instant" });
    });

  /* ---------- abas pelo teclado (setas, Home, End) ---------- */
  function setas(box, itemSel) {
    if (!box) return;
    box.addEventListener("keydown", (e) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
      const it = [...box.querySelectorAll(itemSel)].filter(
        (x) => x.offsetParent !== null,
      );
      const i = it.indexOf(document.activeElement);
      if (i < 0) return;
      e.preventDefault();
      const n =
        e.key === "Home"
          ? 0
          : e.key === "End"
            ? it.length - 1
            : (i + (e.key === "ArrowRight" ? 1 : -1) + it.length) % it.length;
      it[n].focus();
      it[n].click();
    });
  }
  setas(tabs, "button");
  setas($("#per"), "button");
  setas($("#vPainel nav.scroll"), "a");
  document.querySelectorAll(".seg").forEach((s) => setas(s, "button"));
})();

/* =====================================================================
   AlenBank 2.0 · modo privacidade (olho), vibração, skeleton e atalhos
   ===================================================================== */
(() => {
  const $ = (s) => document.querySelector(s),
    root = document.documentElement;

  /* ---------- olho: esconde todos os valores em R$ (igual Nubank) ---------- */
  // marca o elemento de cada texto com "R$"; o CSS borra só esses quando html.priv
  // "R$ 1.234,56" em qualquer texto, ou um número com centavos sozinho ("1.234,56", "−45,90")
  const TEM = /R\$|^\s*[−+-]?\s?\d{1,3}(?:\.\d{3})*,\d{2}\s*$/;
  const marcar = (t) => {
    const el = t.parentElement;
    if (
      !el ||
      el.classList.contains("mny") ||
      el.closest("#lock,#login,#toast,script,style,title,option,button.pri")
    )
      return;
    if (TEM.test(t.nodeValue)) el.classList.add("mny");
  };
  const varrer = (n) => {
    if (n.nodeType === 3) return marcar(n);
    if (n.nodeType !== 1) return;
    const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT);
    let t;
    while ((t = w.nextNode())) marcar(t);
  };
  let fila = new Set(),
    agendado = false;
  new MutationObserver((ms) => {
    for (const m of ms) {
      if (m.type === "characterData") fila.add(m.target);
      else m.addedNodes.forEach((n) => fila.add(n));
    }
    if (!agendado) {
      agendado = true;
      requestAnimationFrame(() => {
        agendado = false;
        const f = fila;
        fila = new Set();
        f.forEach(varrer);
      });
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
  varrer(document.body);
  const olho = $("#bOlho");
  const olhoUi = () => {
    const on = root.classList.contains("priv");
    if (!olho) return;
    olho.setAttribute("aria-pressed", on);
    olho.title = olho.ariaLabel = on ? "Mostrar valores" : "Esconder valores";
  };
  if (olho)
    olho.onclick = () => {
      const on = root.classList.toggle("priv");
      try {
        localStorage.setItem("fpsa_priv", on ? "1" : "0");
      } catch {}
      olhoUi();
      haptic();
    };
  olhoUi();

  /* ---------- vibração leve nos botões (Android: vibrate · iPhone: truque do switch) ---------- */
  let sw = null;
  function haptic() {
    try {
      if (navigator.vibrate) return navigator.vibrate(8);
      // Safari 17.4+ vibra ao alternar um <input switch>; fica invisível
      if (!sw) {
        const l = document.createElement("label");
        l.setAttribute("aria-hidden", "true");
        l.style.cssText = "position:fixed;left:-99px;top:0;opacity:0;pointer-events:none";
        l.innerHTML = '<input type="checkbox" switch tabindex="-1">';
        document.body.append(l);
        sw = l;
      }
      sw.click();
    } catch {}
  }
  window.haptic = haptic;
  const TOQUE =
    "button.pri, .pgb, .tabs button, .seg button, #per button, .bio-btn, .g-btn, .pad button, [data-a='ctPg'], .fab";
  document.addEventListener(
    "click",
    (e) => {
      if (e.isTrusted && e.target.closest && e.target.closest(TOQUE)) haptic();
    },
    true,
  );

  /* ---------- skeleton nas tabelas enquanto carrega ---------- */
  if (root.classList.contains("mx-loading") || $("#hAport")?.textContent.trim() === "—") {
    const linha = (n) =>
      `<tr class="sk-row" aria-hidden="true"><td colspan="${n}"><div class="sk sk-l"></div></td></tr>`;
    document.querySelectorAll("main table tbody:empty").forEach((tb) => {
      const n = tb.closest("table")?.querySelectorAll("thead th").length || 4;
      tb.innerHTML = linha(n) + linha(n) + linha(n);
    });
    const sub = $("#hSub");
    if (sub && /^Carregando/.test(sub.textContent)) sub.textContent = "Carregando seus dados…";
  }

  /* ---------- abrir direto numa aba (notificação → AlenPay) ---------- */
  const irPara = (h) => {
    const v = { "#alenpay": "a", "#cartao": "c", "#negocios": "n", "#painel": "p" }[h];
    if (!v) return;
    const b = document.querySelector(`#tabs [data-v="${v}"]`);
    b && setTimeout(() => b.click(), 200);
  };
  irPara(location.hash);
  navigator.serviceWorker?.addEventListener("message", (e) => {
    if (e.data && e.data.tipo === "abrir") irPara(new URL(e.data.url).hash);
  });
})();
