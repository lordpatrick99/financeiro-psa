  // Cache local dos dados do app.
  //
  // Antes isto era uma chave do localStorage com ~305 KB de JSON. O problema não
  // era o tamanho e sim a forma: localStorage é síncrono, então ler no boot
  // parava a thread principal antes da primeira pintura, e gravar serializava o
  // estado inteiro a cada alteração. IndexedDB lê e grava fora da thread e
  // guarda o objeto direto, sem JSON.stringify no caminho.
  //
  // As preferências pequenas (fpsa_tema, fpsa_view, fpsa_pin...) continuam no
  // localStorage de propósito: são poucos bytes e lidas em código síncrono.
  const Cache = (() => {
    const BANCO = "alenbank";
    const LOJA = "cache";
    const CHAVE = "dados";
    const LS = "financeiro_psa_cache"; // de onde migramos, e para onde caímos

    let pDb = null;
    function db() {
      if (!pDb)
        pDb = new Promise((ok, falha) => {
          if (typeof indexedDB === "undefined")
            return falha(new Error("sem indexedDB"));
          const r = indexedDB.open(BANCO, 1);
          r.onupgradeneeded = () => {
            if (!r.result.objectStoreNames.contains(LOJA))
              r.result.createObjectStore(LOJA);
          };
          r.onsuccess = () => ok(r.result);
          r.onerror = () => falha(r.error || new Error("open falhou"));
          r.onblocked = () => falha(new Error("bloqueado"));
        }).catch((e) => {
          pDb = null; // deixa tentar de novo numa próxima chamada
          throw e;
        });
      return pDb;
    }

    function tx(modo, fn) {
      return db().then(
        (d) =>
          new Promise((ok, falha) => {
            const t = d.transaction(LOJA, modo);
            let pedido;
            try {
              pedido = fn(t.objectStore(LOJA));
            } catch (e) {
              try { t.abort(); } catch {}
              return falha(e);
            }
            t.oncomplete = () => ok(pedido ? pedido.result : undefined);
            t.onerror = () => falha(t.error || new Error("tx falhou"));
            t.onabort = () => falha(t.error || new Error("tx abortada"));
          }),
      );
    }

    // Gravação: só a última versão interessa. Se chegarem várias seguidas
    // enquanto uma está em voo, as do meio são descartadas.
    let gravando = false;
    let proximo = null;
    async function escoar() {
      if (gravando) return;
      gravando = true;
      try {
        while (proximo !== null) {
          const v = proximo;
          proximo = null;
          try {
            await tx("readwrite", (s) => s.put(v, CHAVE));
          } catch {
            // IndexedDB indisponível (aba anônima, cota, objeto não clonável):
            // o localStorage ainda segura o estado, que é o que importa.
            try { localStorage.setItem(LS, JSON.stringify(v)); } catch {}
          }
        }
      } finally {
        gravando = false;
      }
    }

    return {
      // Devolve o objeto do estado, ou null. Nunca lança.
      async ler() {
        try {
          const v = await tx("readonly", (s) => s.get(CHAVE));
          if (v !== undefined && v !== null) return v;
        } catch {}
        // Primeira abertura depois da migração: aproveita o que o localStorage
        // ainda tiver, passa para o IndexedDB e limpa os 305 KB de lá.
        let antigo = null;
        try {
          const c = localStorage.getItem(LS);
          if (c) antigo = JSON.parse(c);
        } catch {}
        if (antigo) {
          try {
            await tx("readwrite", (s) => s.put(antigo, CHAVE));
            localStorage.removeItem(LS);
          } catch {}
        }
        return antigo;
      },

      gravar(S) {
        proximo = S;
        return escoar();
      },

      async apagar() {
        try { await tx("readwrite", (s) => s.delete(CHAVE)); } catch {}
        try { localStorage.removeItem(LS); } catch {}
      },
    };
  })();
