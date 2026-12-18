  /* ---------- senha do app ---------- */
  const pinHash = async (p) => {
    const b = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode("fpsa:" + p),
    );
    return [...new Uint8Array(b)]
      .map((x) => x.toString(16).padStart(2, "0"))
      .join("");
  };
  const pinSalvo = () => {
    try {
      return localStorage.getItem("fpsa_pin") || "";
    } catch {
      return "";
    }
  };
  let pinBuf = "";
  const pinDots = () =>
    [...$("#dots").children].forEach((d, i) =>
      d.classList.toggle("on", i < pinBuf.length),
    );
  /* Face ID / digital (WebAuthn): uma chave só deste aparelho, liberada pela biometria */
  const B64 = (buf) =>
    btoa(String.fromCharCode(...new Uint8Array(buf)))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
  const UNB64 = (s) =>
    Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) =>
      c.charCodeAt(0),
    );
  const bioSalvo = () => {
    try {
      return localStorage.getItem("fpsa_bio") || "";
    } catch {
      return "";
    }
  };
  const bioPode = async () => {
    try {
      return (
        !!window.PublicKeyCredential &&
        (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())
      );
    } catch {
      return false;
    }
  };
  const destravar = () => {
    document.documentElement.classList.remove("locked");
    pinBuf = "";
    ultUso = Date.now();
  };
  async function bioCriar() {
    const cred = await navigator.credentials.create({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        rp: { name: "AlenBank", id: location.hostname },
        user: {
          id: crypto.getRandomValues(new Uint8Array(16)),
          name: (window.Nuvem && Nuvem.email) || "AlenBank",
          displayName: "AlenBank",
        },
        pubKeyCredParams: [
          { type: "public-key", alg: -7 },
          { type: "public-key", alg: -257 },
        ],
        authenticatorSelection: {
          authenticatorAttachment: "platform",
          userVerification: "required",
          residentKey: "discouraged",
        },
        timeout: 60000,
        attestation: "none",
      },
    });
    localStorage.setItem("fpsa_bio", B64(cred.rawId));
  }
  let bioRodando = false;
  async function bioAbrir() {
    const id = bioSalvo();
    if (!id || bioRodando) return;
    bioRodando = true;
    $("#lockMsg").textContent = "Olhe para o celular…";
    try {
      await navigator.credentials.get({
        publicKey: {
          challenge: crypto.getRandomValues(new Uint8Array(32)),
          allowCredentials: [
            { type: "public-key", id: UNB64(id), transports: ["internal", "hybrid"] },
          ],
          userVerification: "required",
          rpId: location.hostname,
          timeout: 60000,
        },
      });
      navigator.vibrate && navigator.vibrate(12);
      destravar();
    } catch (e) {
      $("#lockMsg").textContent = pinSalvo()
        ? "Toque no Face ID ou digite a senha"
        : "Toque em Face ID para entrar";
    } finally {
      bioRodando = false;
    }
  }
  const lockUi = () => {
    const bio = !!bioSalvo(),
      pin = !!pinSalvo();
    $("#bBioLock").hidden = !bio;
    $("#dots").hidden = $("#pad").hidden = !pin;
    $("#lockMsg").textContent = bio ? "AlenBank bloqueado" : "Digite sua senha";
  };
  const travar = () => {
    if (!pinSalvo() && !bioSalvo()) return;
    pinBuf = "";
    pinDots();
    lockUi();
    document.documentElement.classList.add("locked");
    $("#ov").classList.remove("on");
    if (bioSalvo()) setTimeout(bioAbrir, 350);
  };
  $("#bBioLock").onclick = bioAbrir;
  // abriu o app já bloqueado (cold start): prepara a tela e chama o Face ID
  if (document.documentElement.classList.contains("locked")) {
    if (!pinSalvo() && !bioSalvo())
      document.documentElement.classList.remove("locked");
    else {
      lockUi();
      if (bioSalvo()) setTimeout(bioAbrir, 500);
    }
  }
  $("#pad").onclick = async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const k = b.dataset.k;
    if (k === "del") {
      pinBuf = pinBuf.slice(0, -1);
      pinDots();
      return;
    }
    if (k === "esq" && FB) {
      if (
        confirm(
          "Tirar a senha e o Face ID deste aparelho e entrar de novo com sua conta Google?",
        )
      ) {
        try {
          localStorage.removeItem("fpsa_pin");
          localStorage.removeItem("fpsa_bio");
        } catch {}
        await Nuvem.sair();
        location.reload();
      }
      return;
    }
    if (k === "esq") {
      const c = prompt("Para tirar a senha, digite a chave de acesso do app:");
      if (c && c.trim() === CFG.key) {
        try {
          localStorage.removeItem("fpsa_pin");
        } catch {}
        document.documentElement.classList.remove("locked");
        toast("Senha removida. Crie outra em Nuvem e backup › Senha do app.");
      } else if (c) $("#lockMsg").textContent = "Chave incorreta";
      return;
    }
    if (pinBuf.length >= 4) return;
    pinBuf += b.textContent;
    pinDots();
    if (pinBuf.length === 4) {
      const ok = (await pinHash(pinBuf)) === pinSalvo();
      if (ok) {
        destravar();
      } else {
        $("#dots").classList.add("err");
        $("#lockMsg").textContent = "Senha errada";
        setTimeout(() => {
          $("#dots").classList.remove("err");
          pinBuf = "";
          pinDots();
        }, 350);
      }
    }
  };
  document.addEventListener("keydown", (e) => {
    if (!document.documentElement.classList.contains("locked")) return;
    if (/^\d$/.test(e.key)) {
      const b = [...$("#pad").children].find((x) => x.textContent === e.key);
      b && b.click();
    } else if (e.key === "Backspace") $("#pad [data-k=del]").click();
  });
  // bloqueia depois de 20 minutos sem uso (com o app aberto ou em segundo plano)
  const SEM_USO = 20 * 60000;
  let escondido = 0,
    ultUso = Date.now();
  ["pointerdown", "keydown", "wheel", "touchstart"].forEach((ev) =>
    document.addEventListener(ev, () => (ultUso = Date.now()), {
      passive: true,
      capture: true,
    }),
  );
  setInterval(() => {
    if (
      !document.hidden &&
      !document.documentElement.classList.contains("locked") &&
      Date.now() - ultUso > SEM_USO
    )
      travar();
  }, 30000);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) escondido = Date.now();
    else if (
      escondido &&
      Date.now() - Math.max(escondido, ultUso) > SEM_USO
    )
      travar();
  });
  $("#bBio").onclick = async () => {
    if (bioSalvo())
      return form(
        "Face ID / digital",
        [],
        () => {
          try {
            localStorage.removeItem("fpsa_bio");
          } catch {}
          toast("Face ID desligado neste aparelho.");
          cfgSeg();
        },
        {
          ok: "Desligar",
          info: "O Face ID está ligado neste aparelho: o app pede ao abrir e depois de 20 minutos sem uso.",
        },
      );
    if (!(await bioPode())) {
      toast("Este aparelho não tem Face ID, Touch ID ou digital disponível para sites.");
      return;
    }
    try {
      await bioCriar();
      toast("Face ID ligado. O app pede ao abrir e depois de 20 minutos sem uso.");
      cfgSeg();
    } catch (e) {
      toast("Não consegui ligar o Face ID" + (e && e.name === "NotAllowedError" ? ": cancelado." : "."));
    }
  };
  // Configurações › Segurança: mostra o que está ligado
  function cfgSeg() {
    const b = $("#bBio");
    if (b) b.textContent = bioSalvo() ? "Face ID: ligado" : "Ligar Face ID";
    const p = $("#bPin");
    if (p) p.textContent = pinSalvo() ? "Senha: ligada" : "Criar senha";
  }
  cfgSeg();
  $("#bPin").onclick = () => {
    const tem = !!pinSalvo();
    form(
      tem ? "Senha do app" : "Criar senha do app",
      [
        ...(tem ? [{ k: "atual", label: "Senha atual", type: "text" }] : []),
        {
          k: "nova",
          label: tem
            ? "Nova senha (4 números) — deixe vazio para remover"
            : "Senha (4 números)",
          type: "text",
        },
        { k: "rep", label: "Repita a nova senha", type: "text" },
      ],
      async (o) => {
        if (tem && (await pinHash(o.atual)) !== pinSalvo()) {
          toast("Senha atual errada.");
          return;
        }
        if (!o.nova && tem) {
          try {
            localStorage.removeItem("fpsa_pin");
          } catch {}
          toast("Senha removida deste aparelho.");
          cfgSeg();
          return;
        }
        if (!/^\d{4}$/.test(o.nova)) {
          toast("Use exatamente 4 números.");
          return;
        }
        if (o.nova !== o.rep) {
          toast("As senhas não conferem.");
          return;
        }
        try {
          localStorage.setItem("fpsa_pin", await pinHash(o.nova));
        } catch {}
        toast("Senha criada. O app pede ao abrir e depois de 20 minutos sem uso.");
        cfgSeg();
      },
      {
        info: "Fica só neste aparelho. Se esquecer, dá para tirar a senha com a chave de acesso.",
      },
    );
    setTimeout(
      () =>
        document.querySelectorAll("#dlg input").forEach((i) => {
          i.inputMode = "numeric";
          i.maxLength = 4;
          i.type = "password";
          i.autocomplete = "off";
        }),
      40,
    );
  };

  /* ---------- desfazer várias ações + histórico de alterações (auditoria) ---------- */
  function desfazerAte(n) {
    if (!n || n > undo.length) return;
    window.__mxMut = Date.now();
    const msgs = undoMsg.slice(-n).reverse();
    S = norm(JSON.parse(undo[undo.length - n]));
    undo.splice(-n);
    undoMsg.splice(-n);
    pend.push(`Desfeito (${n}): ` + msgs.join(" · "));
    render();
    queue();
    toast(n === 1 ? "Desfeito: " + msgs[0] : `${n} ações desfeitas`);
    $("#bUndo").disabled = !undo.length;
  }
  const quando = (t) => {
    const d = Date.now() - t;
    if (d < 60000) return "agora";
    if (d < 3600000) return Math.round(d / 60000) + " min atrás";
    if (d < 86400000) return Math.round(d / 3600000) + " h atrás";
    return fdt(t);
  };
  async function abrirHistorico() {
    const sess = undoMsg
      .map((m, i) => [String(undoMsg.length - i), m])
      .reverse();
    const lista = sess.length
      ? `<div class="hlist">${sess
          .map(
            ([n, m], i) =>
              `<div class="hl-i"><span><b>${esc(m)}</b><small>${i === 0 ? "última ação" : i + 1 + "ª mais recente"}</small></span><button type="button" class="sm" data-desf="${n}">${i === 0 ? "Desfazer" : "Voltar até aqui"}</button></div>`,
          )
          .join("")}</div>`
      : '<p class="note">Nenhuma ação para desfazer nesta sessão.</p>';
    const top =
      `<h4 class="hl-t">Desfazer (esta sessão)</h4>${lista}` +
      (FB
        ? `<h4 class="hl-t">Quem mudou o quê (todos os aparelhos)</h4><div class="hlist" id="logL"><div class="sk sk-l"></div><div class="sk sk-l"></div><div class="sk sk-l"></div></div>`
        : "");
    form("Histórico de alterações", [], () => {}, { top, ok: "Fechar" });
    $("#dlg").querySelectorAll("[data-desf]").forEach(
      (b) =>
        (b.onclick = () => {
          $("#ov").classList.remove("on");
          desfazerAte(+b.dataset.desf);
        }),
    );
    if (!FB) return;
    try {
      const L = await Nuvem.listarLog(60);
      const el = $("#logL");
      if (!el) return;
      el.innerHTML = L.length
        ? L.map(
            (x) =>
              `<details class="hl-i log"><summary><span><b>${esc((x.msgs || []).join(" · ") || "Alteração")}</b><small>${esc(quando(x.t))} · ${esc((x.quem || "").split("@")[0])} · v${x.versao}</small></span></summary>${
                (x.mud || []).length
                  ? `<ul>${x.mud
                      .map(
                        (m) =>
                          `<li><code>${esc(m.p)}</code> ${m.a == null ? "" : `<s>${esc(m.a)}</s> → `}${m.d == null ? "<i>removido</i>" : esc(m.d)}</li>`,
                      )
                      .join("")}</ul>`
                  : '<p class="note">Sem detalhes.</p>'
              }</details>`,
          ).join("")
        : '<p class="note">Ainda não há alterações registradas.</p>';
    } catch (e) {
      $("#logL") &&
        ($("#logL").innerHTML = `<p class="note">Não consegui ler o histórico: ${esc((e && e.message) || "erro")}</p>`);
    }
  }
  $("#bLog").onclick = abrirHistorico;
  // segurar o botão Desfazer (ou clique direito) abre a lista
  {
    const b = $("#bUndo");
    let t = 0;
    b.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      abrirHistorico();
    });
    b.addEventListener("pointerdown", () => {
      t = setTimeout(() => {
        t = -1;
        navigator.vibrate && navigator.vibrate(15);
        abrirHistorico();
      }, 550);
    });
    ["pointerup", "pointerleave", "pointercancel"].forEach((ev) =>
      b.addEventListener(ev, () => t > 0 && clearTimeout(t)),
    );
    b.addEventListener(
      "click",
      (e) => {
        if (t === -1) {
          e.stopImmediatePropagation();
          e.preventDefault();
          t = 0;
        }
      },
      true,
    );
    b.title = "Desfazer (segure para ver o histórico)";
  }

  // virou o dia com o app aberto: atrasos, multa e mora se atualizam sozinhos
  {
    let dia = today();
    setInterval(() => {
      if (today() !== dia) {
        dia = today();
        S && render();
      }
    }, 60000);
  }

  /* ---------- notificações push ---------- */
  function pushUi() {
    const b = $("#bPush");
    if (!b) return;
    b.textContent =
      FB && Nuvem.pushAtivo() ? "Notificações: ligadas" : "Ativar notificações";
  }
  $("#bPush").onclick = async () => {
    const m = $("#pushMsg");
    if (!FB) {
      m.textContent = "As notificações funcionam com o login Google (Firebase).";
      return;
    }
    if (Nuvem.pushAtivo()) {
      await Nuvem.desativarPush();
      m.textContent = "Notificações desligadas neste aparelho.";
      pushUi();
      return;
    }
    m.textContent = "Pedindo permissão…";
    try {
      await Nuvem.ativarPush();
      m.textContent =
        "Pronto! Às 7h você recebe aqui as parcelas AlenPay do dia e as atrasadas (o e-mail continua).";
    } catch (e) {
      m.textContent = (e && e.message) || "Não deu certo.";
    }
    pushUi();
  };
  pushUi();
  if (!FB) ["#bSair", "#bPush"].forEach((x) => $(x) && ($(x).hidden = true));

