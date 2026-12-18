  /* ---------- Google Drive (Apps Script) ---------- */
  function semear() {
    S.semeadoNegocios = true;
  }
  async function carregar() {
    const r = await api("carregar");
    if (r.vazio) return migrar();
    ver = r.versao;
    info = r;
    if (r.pasta) {
      $("#lPasta").href = r.pasta;
      $("#lPasta").hidden = false;
    }
    const raw = JSON.parse(r.data);
    S = norm(raw);
    undo = [];
    undoMsg = [];
    if (!raw.semeadoNegocios) semear();
    if (!S.cartao) {
      semearCartao();
      queue();
    }
    if (virarMes()) queue();
    if (autoSant()) queue();
    const sd = mergeSeed();
    $("#bUndo").disabled = true;
    cache();
    render();
    status("ok", FB ? "Sincronizado" : "Sincronizado com o Drive");
    if (sd) queue();
  }
  /* ---------- primeira vez no Firebase: traz os dados do Drive ---------- */
  async function migrar() {
    let base = null,
      origem = "";
    const tenta = async () => {
      try {
        const d = await apiDrive("carregar");
        base = JSON.parse(d.data);
        origem = "Google Drive";
      } catch {}
    };
    if (temDrive) await tenta();
    if (!base) {
      status("err", "Nuvem vazia");
      form(
        "Trazer seus dados para o Firebase",
        [
          {
            k: "key",
            label: "Chave de acesso do Drive (a mesma de antes)",
            type: "text",
            value: CFG.key,
          },
        ],
        async (o) => {
          try {
            if (o.key.trim()) localStorage.setItem("fpsa_api_key", o.key.trim());
          } catch {}
          await tenta();
          if (!base) {
            toast("Não consegui ler o Drive com essa chave.");
            setTimeout(migrar, 600);
            return;
          }
          await subir();
        },
        {
          ok: "Importar do Drive",
          info: "A nuvem nova ainda está vazia. Com a chave antiga eu copio tudo do arquivo financeiro-psa-db.json do Drive (o arquivo continua lá, intacto).",
        },
      );
      return;
    }
    await subir();
    async function subir() {
      status("busy", "Copiando do " + origem + "…");
      await Nuvem.salvar(JSON.stringify(norm(base)), 0, [
        "Dados trazidos do " + origem + " para o Firebase",
      ]);
      toast("Pronto! Seus dados agora estão no Firebase.");
      await carregar();
    }
  }

  /* ---------- tela de login (Google) ---------- */
  function pedirLogin(msg) {
    document.documentElement.classList.add("precisa-login");
    $("#login").hidden = false;
    $("#loginMsg").textContent = msg || Nuvem.erro || "";
    $("#bLogin").onclick = async () => {
      $("#loginMsg").textContent = "Abrindo o Google…";
      try {
        const u = await Nuvem.entrar();
        if (u) location.reload();
      } catch (e) {
        $("#loginMsg").textContent = (e && e.message) || "Não deu certo.";
      }
    };
  }
  if ($("#bSair"))
    $("#bSair").onclick = () =>
      form("Sair da conta", [], async () => {
        await Nuvem.sair();
        try {
          localStorage.removeItem("financeiro_psa_cache");
        } catch {}
        location.reload();
      }, {
        ok: "Sair",
        info: "Este aparelho vai pedir o login Google de novo. Seus dados continuam na nuvem.",
      });

  if (FB)
    Nuvem.pronto.then((u) => {
      if (!u) return pedirLogin();
      $("#cfgConta") &&
        ($("#cfgConta").textContent =
          "Conectado como " + Nuvem.email + " · bloqueia após 20 min sem uso");
      iniciar();
    });
  else if (ONLINE) iniciar();
  function iniciar() {
    try {
      const c = localStorage.getItem("financeiro_psa_cache");
      if (c) {
        S = norm(JSON.parse(c));
        render();
        status("busy", "Atualizando…");
      }
    } catch {}
    carregar().catch((e) => {
      const m = (e && e.message) || "";
      if (FB && /permission|permiss/i.test(m)) {
        Nuvem.sair();
        pedirLogin("Esta conta Google não tem acesso ao AlenBank. Entre com a conta do Patrick.");
        return;
      }
      if (!FB && /chave/i.test(m)) {
        status("err", "Chave inválida");
        conectar();
        return;
      }
      status(
        "err",
        S ? "Offline — mostrando a última cópia" : "Não carregou da " + ONDE,
      );
      if (!S)
        $("#hSub").textContent =
          `Erro ao ler ${FB ? "a nuvem" : "o Drive"}: ` +
          m +
          ". Verifique a internet e abra de novo.";
    });
    // outro aparelho alterou? confere a cada 30 s com a página visível
    setInterval(async () => {
      if (document.hidden || saving || timer) return;
      // virou o dia 05 com o app aberto? troca a previsão pelo valor exato
      if (S && autoSant()) {
        render();
        queue();
        return;
      }
      if (FB) return; // no Firebase o aviso chega na hora (escutar)
      try {
        const v = await api("versao");
        if (v !== ver && !saving && !timer) await carregar();
      } catch {}
    }, 30000);
    // outro aparelho salvou: recarrega na hora
    if (FB)
      Nuvem.escutar((v) => {
        if (v !== ver && !saving && !timer) carregar().catch(() => {});
      });
    document.addEventListener("visibilitychange", () => {
      if (!FB && !document.hidden && !saving && !timer)
        api("versao")
          .then((v) => {
            if (v !== ver) carregar();
          })
          .catch(() => {});
    });
  }
  if (!ONLINE) {
    try {
      const c = localStorage.getItem("financeiro_psa_cache");
      if (c) {
        S = norm(JSON.parse(c));
        if (!S.cartao) semearCartao();
        virarMes();
        autoSant();
        render();
      }
    } catch {}
    status("err", "Não conectado");
    $("#hSub").textContent =
      "Toque em Conectar para ligar o app à sua base no Drive.";
    // abre o "Conectar" sozinho só na primeira vez neste aparelho;
    // depois fica só o selo "Não conectado" no topo (toque nele para conectar)
    let viu = false;
    try {
      viu = localStorage.getItem("fpsa_conectar_visto") === "1";
      localStorage.setItem("fpsa_conectar_visto", "1");
    } catch {}
    if (!viu) setTimeout(conectar, 300);
  }
}
