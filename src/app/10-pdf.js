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

