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
