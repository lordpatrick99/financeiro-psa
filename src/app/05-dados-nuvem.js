  /* ---------- mudanças, desfazer e salvamento ---------- */
  function mutate(msg, fn) {
    if (!canWrite) {
      toast("Sem permissão para salvar nesta visualização.");
      return;
    }
    undo.push(JSON.stringify(S));
    undoMsg.push(msg);
    pend.push(msg);
    if (undo.length > 30) {
      undo.shift();
      undoMsg.shift();
    }
    $("#bUndo").title = "Desfazer: " + msg;
    window.__mxMut = Date.now(); // os números só animam após uma ação sua
    fn(S);
    occVer = null;
    S.historico.unshift({ t: Date.now(), txt: msg });
    S.historico = S.historico.slice(0, 200);
    S.atualizado = Date.now();
    render();
    queue();
    toast(msg, true);
    $("#bUndo").disabled = false;
  }
  let undoMsg = [],
    pend = []; // mensagens ainda não salvas (vão para o log de auditoria)
  // ponte para js/alenpay.js (mesmos dados, desfazer e salvamento no Drive)
  window.FPSA = {
    get S() {
      return S;
    },
    mutate: (m, f) => mutate(m, f),
    form: (...a) => form(...a),
    toast: (...a) => toast(...a),
    need: () => need(),
    pdfGo: (f) => pdfGo(f),
    pdfDoc: () => pdfDoc(),
    pdfOut: (P, n) => pdfOut(P, n),
    selic: () => selicAtual(),
    extenso: (v) => extenso(v),
  };
  function doUndo() {
    if (!undo.length) return;
    window.__mxMut = Date.now();
    S = norm(JSON.parse(undo.pop()));
    const m = undoMsg.pop();
    pend.push("Desfeito: " + (m || "última alteração"));
    render();
    queue();
    toast("Desfeito: " + (m || "última alteração"));
    $("#bUndo").disabled = !undo.length;
    $("#bUndo").title = undo.length
      ? "Desfazer: " + undoMsg[undoMsg.length - 1]
      : "Nada para desfazer";
  }
  const GS =
    typeof google !== "undefined" && google.script && google.script.run;
  const API_PADRAO =
    "https://script.google.com/macros/s/AKfycbz_nQzFW8du2pzn6ATmKgUmUqQwjfxpWPIGe1ABe9TFsNgSQ3V-BHHQc_irWn7MNXzK/exec";
  const CFG = {
    get url() {
      try {
        return localStorage.getItem("fpsa_api_url") || API_PADRAO;
      } catch {
        return API_PADRAO;
      }
    },
    get key() {
      try {
        return localStorage.getItem("fpsa_api_key") || "";
      } catch {
        return "";
      }
    },
  };
  // Firebase (js/nuvem.js) quando configurado; senão, a API antiga do Drive
  const FB = !!(window.Nuvem && Nuvem.ativo),
    temDrive = !!(CFG.url && CFG.key),
    REMOTE = !FB && !GS && temDrive,
    ONLINE = FB || GS || REMOTE,
    ONDE = FB ? "nuvem" : "Drive";
  const api = (fn, ...a) => (FB ? Nuvem[fn](...a) : apiDrive(fn, ...a));
  const apiDrive = (fn, ...a) =>
    GS && !FB
      ? new Promise((ok, no) =>
          google.script.run
            .withSuccessHandler(ok)
            .withFailureHandler(no)
            [fn](...a),
        )
      : fetch(CFG.url, {
          method: "POST",
          body: JSON.stringify({ k: CFG.key, fn, a }),
          redirect: "follow",
        })
          .then((r) => r.json())
          .then((j) => {
            if (j.erro) throw new Error(j.erro);
            return j.r;
          });
  function conectar() {
    form(
      "Conectar à sua base",
      [
        {
          k: "key",
          label: "Chave de acesso",
          type: "text",
          value: CFG.key,
          req: 1,
        },
        {
          k: "url",
          label: "Endereço da API (só mude se trocar a API)",
          type: "text",
          value: CFG.url,
          req: 1,
        },
      ],
      (o) => {
        try {
          localStorage.setItem("fpsa_api_key", o.key.trim());
          if (o.url.trim() !== API_PADRAO)
            localStorage.setItem("fpsa_api_url", o.url.trim());
          else localStorage.removeItem("fpsa_api_url");
        } catch {}
        location.reload();
      },
      {
        ok: "Conectar",
        info: "Fica salvo só neste aparelho. Os dados continuam no arquivo financeiro-psa-db.json do seu Drive.",
      },
    );
  }
  let ver = 0,
    info = {};
  // grava no IndexedDB sem esperar: o Cache já engole os erros e descarta
  // gravações intermediárias quando chegam várias seguidas
  const cache = () => {
    Cache.gravar(S);
  };
  function queue() {
    cache();
    clearTimeout(timer);
    if (!ONLINE) {
      status("err", "Sem conexão configurada");
      return;
    }
    status("busy", "Salvando…");
    timer = setTimeout(() => {
      timer = null;
      flush();
    }, 700);
  }
  async function flush() {
    if (saving) {
      again = true;
      return;
    }
    saving = true;
    again = false;
    try {
      const msgs = pend.splice(0);
      let r;
      try {
        r = await api("salvar", JSON.stringify(S), ver, msgs);
      } catch (e) {
        pend.unshift(...msgs);
        throw e;
      }
      if (r.conflito) {
        S = norm(JSON.parse(r.data));
        ver = r.versao;
        undo = [];
        undoMsg = [];
        render();
        toast(
          "Havia uma alteração mais nova feita em outro aparelho. Carreguei ela: confira e refaça sua última mudança, se precisar.",
        );
      } else {
        ver = r.versao;
        status("ok", `Salvo ${FB ? "na nuvem" : "no Drive"} às ` + fdt(Date.now()).slice(11));
      }
    } catch (e) {
      status("err", "Não salvou — tentando de novo");
      setTimeout(queue, 4000);
    }
    saving = false;
    if (again) flush();
  }
  function status(k, t) {
    const s = $("#st");
    s.className = "pill " + k;
    s.lastElementChild.textContent = t;
    // No celular o selo encolhe para um pontinho colorido e o texto some da tela.
    // O rótulo acessível e o title mantêm o significado em qualquer largura.
    s.setAttribute("aria-label", t);
    s.title = t;
    // desconectado: o selo vira um botão que abre o "Conectar"
    if (k === "err") {
      s.setAttribute("role", "button");
      s.tabIndex = 0;
      s.title = t + " — toque para conectar o app à sua base";
    } else {
      s.removeAttribute("role");
      s.removeAttribute("tabindex");
    }
  }
  let tt;
  function toast(m, u) {
    $("#tMsg").textContent = m;
    $("#tUndo").style.display = u ? "" : "none";
    $("#toast").classList.add("on");
    clearTimeout(tt);
    tt = setTimeout(() => $("#toast").classList.remove("on"), 5000);
  }

