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
