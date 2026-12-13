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
