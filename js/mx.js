/* Financeiro PSA · movimento.
 * Regra da casa (skills de Emil Kowalski): só anima o que tem um motivo,
 * e o que é usado dezenas de vezes por dia fica instantâneo.
 *
 * Fica:  modal e toast entrando/saindo (evitam troca brusca, uso ocasional)
 *        campo inválido treme (feedback)
 *        número muda só quando VOCÊ altera algo (mostra a mudança real)
 *        check de pago (feedback), selo de pendências (mudança de estado)
 *        troca de tema com revelação circular (rara)
 *        abrir sanfona / trocar mês: só opacidade, curta
 * Saiu:  troca de aba com deslize, contagem de números ao abrir,
 *        cartões surgindo ao rolar, gráficos crescendo a cada tela,
 *        inclinação 3D, confete, parede animada e cortina na senha. */
(() => {
  const $ = (s) => document.querySelector(s);
  const mqRM = matchMedia("(prefers-reduced-motion: reduce)");
  const RM = () => mqRM.matches;
  const root = document.documentElement;
  const VT = !!document.startViewTransition;
  const once = (el, c, ms) => {
    if (!el || RM()) return;
    el.classList.remove(c);
    void el.offsetWidth;
    el.classList.add(c);
    clearTimeout(el["_t" + c]);
    el["_t" + c] = setTimeout(() => el.classList.remove(c), ms || 400);
  };

  /* ---------- indicador das abas e segmentos (sem deslizar: troca na hora) ---------- */
  function slider(box) {
    if (!box || box._mx) return;
    box._mx = 1;
    box.classList.add("mx-sl");
    const ind = document.createElement("i");
    ind.className = "mx-ind";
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
  document.querySelectorAll("#tabs, .seg").forEach(slider);

  /* ---------- tema: revelação circular a partir do botão (rara) ---------- */
  const tb = $("#bTema"),
    temaH = tb && tb.onclick;
  if (tb && temaH) {
    tb.onclick = (e) => {
      const r = tb.getBoundingClientRect();
      const menu = $("#bMais"),
        rm = menu && menu.getBoundingClientRect();
      // o botão de tema agora mora no menu ⋯: revela a partir dele
      const src = r.width ? r : rm;
      if (src) {
        root.style.setProperty("--mx-x", src.left + src.width / 2 + "px");
        root.style.setProperty("--mx-y", src.top + src.height / 2 + "px");
      }
      if (VT && !RM()) {
        root.classList.add("mx-theme");
        const t = document.startViewTransition(() => temaH.call(tb, e));
        t.finished.finally(() => root.classList.remove("mx-theme"));
      } else temaH.call(tb, e);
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
  exitAnim($("#ov"), 180);
  exitAnim($("#toast"), 200);

  /* campo inválido no formulário: tremida curta */
  const dlg = $("#dlg");
  if (dlg)
    dlg.addEventListener(
      "invalid",
      (e) => {
        const f = e.target.closest("label,.fl") || e.target;
        once(f, "mx-shake", 360);
      },
      true,
    );

  /* ---------- números: só animam quando uma ação sua mudou o valor ----------
   * Trocar de mês, de aba ou de período NÃO anima (não é mudança de valor). */
  const BRL = (v) =>
    v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const parse = (t) => {
    t = (t || "").trim();
    if (!/^-?\s?R\$\s?-?[\d.]+,\d{2}$/.test(t.replace(/ /g, " "))) return null;
    const n = +t.replace(/[^\d,-]/g, "").replace(",", ".");
    return isNaN(n) ? null : n;
  };
  const last = new Map();
  function keyOf(el) {
    if (el.id) return el.id;
    const card = el.closest(".kp>div,.st5>div,.ind>div,.hpat");
    const lab = card && card.querySelector("span");
    return card ? (lab ? lab.textContent.trim() : null) : null;
  }
  function tween(el, from, to) {
    const dur = 420,
      t0 = performance.now();
    cancelAnimationFrame(el._mxR);
    const step = (now) => {
      const p = Math.min(1, (now - t0) / dur),
        e = 1 - Math.pow(1 - p, 3), // ease-out
        v = p >= 1 ? to : from + (to - from) * e;
      const s = BRL(v);
      el._mxW = s;
      el.textContent = s;
      if (p < 1) el._mxR = requestAnimationFrame(step);
    };
    el._mxR = requestAnimationFrame(step);
  }
  const porVoce = () => Date.now() - (window.__mxMut || 0) < 1200;
  function seeNum(el) {
    const t = el.textContent;
    if (el._mxW === t) return;
    const n = parse(t),
      k = keyOf(el);
    if (n === null || !k) return;
    const prev = last.get(k);
    last.set(k, n);
    if (prev === undefined || RM() || document.hidden || !porVoce()) return;
    if (Math.abs(prev - n) < 0.005) return;
    tween(el, prev, n);
    once(el, n > prev ? "mx-up" : "mx-dn", 900);
  }
  const NUMSEL = "#hAport,.kp b,.st5 > div > b,.ind b,.hpat b";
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
  ["#hAport", "#kp", "#nStats", "#ind", "#hPat", "#ctKpi"].forEach((s) => {
    const el = $(s);
    if (el)
      numObs.observe(el, {
        childList: true,
        subtree: true,
        characterData: true,
      });
  });

  /* selo de pendências na aba Negócios */
  const badge = $("#tabBadge");
  let bPrev = badge ? badge.textContent : "";
  if (badge)
    new MutationObserver(() => {
      const t = badge.textContent;
      if (t && t !== bPrev) once(badge, "mx-bump", 400);
      bPrev = t;
    }).observe(badge, { childList: true, characterData: true, subtree: true });

  /* ---------- carregando: esqueleto enquanto os dados não chegam ---------- */
  const hA = $("#hAport"),
    hS = $("#hSub");
  const loaded = () =>
    (hA && hA.textContent.trim() !== "—") ||
    (hS && !/^Carregando/.test(hS.textContent));
  if (!loaded()) {
    root.classList.add("mx-loading");
    const fim = () => {
      lo.disconnect();
      root.classList.remove("mx-loading");
    };
    const lo = new MutationObserver(() => loaded() && fim());
    [hA, hS].forEach(
      (x) =>
        x &&
        lo.observe(x, { childList: true, characterData: true, subtree: true }),
    );
    setTimeout(fim, 15000);
  }

  /* ---------- sanfonas e calendário: aparecem com opacidade curta ---------- */
  const OPEN = ["#histBox", "#hmBox", "#rkBox", "#recList", "#ucBox", "#gaBox", "#alBox"];
  const accObs = new MutationObserver((ms) =>
    ms.forEach((m) => {
      if (m.oldValue !== null && !m.target.hidden)
        once(m.target, "mx-open", 220);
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
          once(calx.querySelector(".calwrap"), "mx-open", 220);
      }),
    ).observe(calx, {
      attributes: true,
      attributeFilter: ["class"],
      attributeOldValue: true,
    });

  /* ---------- troca de mês: o conteúdo novo aparece com opacidade (150 ms) ---------- */
  function nav(btn, targets) {
    const b = $(btn);
    if (!b) return;
    b.addEventListener("click", () =>
      requestAnimationFrame(() =>
        targets.forEach((s) => once($(s), "mx-swap", 160)),
      ),
    );
  }
  ["#cPrev", "#cNext", "#cHoje"].forEach((b) =>
    nav(b, ["#cMes", "#cal", "#cList", "#nStats"]),
  );
  ["#mbPrev", "#mbNext", "#mbHoje"].forEach((b) => nav(b, ["#mbox"]));
  ["#ctPrev", "#ctNext", "#ctHoje"].forEach((b) =>
    nav(b, ["#ctMes", "#tCt", "#ppCt", "#ctKpi"]),
  );
  ["#rkPrev", "#rkNext"].forEach((b) => nav(b, ["#rkKpi", "#rkBars", "#rkCols"]));

  /* ---------- pago / recebido: o check confirma (sem confete) ---------- */
  document.addEventListener(
    "click",
    (e) => {
      const b = e.target.closest(".pay,.pgb");
      if (!b) return;
      const was = b.classList.contains("on"),
        id = b.dataset.id,
        p = b.dataset.p;
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          const nb = b.isConnected
            ? b
            : document.querySelector(
                id
                  ? `.pay[data-id="${CSS.escape(id)}"],.pgb[data-id="${CSS.escape(id)}"]`
                  : `.pgb[data-p="${CSS.escape(p || "")}"]`,
              );
          if (!was && nb && nb.classList.contains("on")) once(nb, "mx-ok", 360);
        }),
      );
    },
    true,
  );
})();
