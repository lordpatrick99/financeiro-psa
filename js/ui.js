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
  ["#tgHist", "#tgHm", "#tgRk", "#tgAl", "#tgRec", "#tgGa", "#tgUc"].forEach(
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
