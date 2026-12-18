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

