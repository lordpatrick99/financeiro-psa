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
<button type="button" role="menuitem" data-m="help">${IC.help}<span>Como funciona esta aba</span></button>
<button type="button" role="menuitem" data-m="tema">${esc ? IC.sun : IC.moon}<span>${esc ? "Tema claro" : "Tema escuro"}</span></button>
<hr>
<button type="button" role="menuitem" data-m="cfg">${IC.gear}<span>Configurações<small>Drive, backup, senha, datas e exportar</small></span></button>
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
