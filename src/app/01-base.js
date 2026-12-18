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

