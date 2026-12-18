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
