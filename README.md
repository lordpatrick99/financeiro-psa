# AlenBank · Digital Bank

App (PWA) de finanças de Patrick Alencar, antes chamado **Financeiro PSA**. Abre no navegador e instala no celular como app.
Os dados ficam no **Firebase** (Firestore), com login Google, sincronização na hora entre aparelhos,
log de auditoria e backup diário. O arquivo antigo do Drive continua lá, intacto, e é importado sozinho no primeiro login.

Endereço: https://lordpatrick99.github.io/financeiro-psa/

## Abas

| Aba | Para que serve |
| --- | --- |
| **Painel** | Disponível, patrimônio, empréstimos, investimentos, balanço Cleber + Angélica e histórico |
| **Negócios** | Receitas, despesas, juros do mês, juros por cliente, recibos de aluguel, fixos e parcelados |
| **Cartão** | Fatura por mês, quanto cada pessoa deve, projeção das parcelas e uso do cartão por pessoa |
| **AlenPay** | Simulador de empréstimo e de cartão parcelado, clientes, contratos em PDF e controle de pagamentos |

### AlenPay
Ordem da tela, de cima para baixo:
- **Contrato no topo**: KPIs do contrato que você está vendo (ganho, juros recebidos, saldo devedor, próxima parcela, ganho acima do CDI) e o gráfico **Empréstimo × CDI 100%** com as parcelas reais. Toque num contrato da lista (ou nos botões do topo) para trocar.
- **Contratos e pagamentos**: parcelas numa lista compacta e rolável que abre na próxima em aberto; **Amortizar** (reduzir prazo ou parcela, recalcula as parcelas em aberto), quitação antecipada, PDF e o destino do dinheiro de cada parcela:
  - *Conservador* (contratos ligados a uma reposição): a parcela inteira primeiro repõe a reposição, depois devolve o seu capital (sua parte no Emprestado diminui e o dinheiro volta ao Disponível) e só depois de recuperar todo o valor emprestado vira ganho no **Total aportado**.
  - *Juros → aportado*: os juros de cada parcela somam no Total aportado.
  - *Não mexer no painel*.
  - Desfazer um pagamento estorna o que foi lançado no aportado e na reposição.
- **Reposição** (ex.: 50 mil tirados do C+A): quanto falta, **sua parte do empréstimo** (o que você já repôs; conta como **Emprestado** no painel), botão **+ Repor** (sai do Disponível e vira sua parte; patrimônio não muda), previsão só com as parcelas e histórico. Some sozinha ao chegar em 100%. O Balanço C + A do painel não muda.
- **Simulador** (recolhível): empréstimo Price ou SAC (IOF opcional, dias até a 1ª parcela, bem em penhor) ou cartão parcelado de 1x a 12x, com os KPIs da simulação, o gráfico contra o CDI e a tabela parcela a parcela. Nada é salvo enquanto só simula.
- **Clientes**: cadastro simples (nome, CPF, telefone, e-mail, endereço, renda).

O e-mail diário das 7h (Apps Script) avisa as parcelas AlenPay que vencem no dia (dia de cobrar) e as atrasadas.

## Segurança e conforto
- **Login Google** uma vez em cada aparelho; só a conta do Patrick entra (regras em `firestore.rules`).
- **Face ID / digital** (WebAuthn) ao abrir e depois de **20 minutos sem uso**. A senha de 4 números continua como alternativa.
- **Olho 👁** no topo: esconde todos os valores (fica lembrado no aparelho).
- **Histórico de alterações**: ⋯ › Histórico (ou segure o Desfazer). Desfaz várias ações de uma vez e mostra quem mudou o quê, com antes → depois.
- **Notificações push** às 7h (Configurações › Ativar notificações; no iPhone, com o app instalado na Tela de Início). O e-mail continua.

## Cartão: importar fatura
Botão **Importar fatura** (ao lado do PDF resumo). Lê PDF, CSV ou Excel do Santander, põe em ordem de data com a parcela certa,
reconhece o que já foi lançado e sugere a **categoria** por regras (ex.: `ifood|rappi → Alimentação`, editáveis). A **pessoa fica em branco**.

## Arquivos

| Arquivo | Conteúdo |
| --- | --- |
| `index.html` | estrutura das telas |
| `css/estilos.css` | todos os estilos; começa pelo bloco **Design system** (todos os tokens `:root` num lugar só) |
| `js/calculos.js` | **cálculos puros** (Disponível, patrimônio, juros, parcelas, atrasos, indicadores, CSV, leitura de fatura, resumo do topo), sem tela e sem rede |
| `src/app/*.js` | o app em módulos: base, painel (cálculos, gráficos, render), dados/nuvem, formulários, negócios, cartão, importar fatura, PDF, segurança, ferramentas, iniciar |
| `js/app.js` | **gerado** por `node tools/montar.mjs` juntando `src/app/` (não edite direto; a publicação confere) |
| `js/nuvem.js` | Firebase: login Google, Firestore em seções, log de auditoria, backups, push |
| `js/firebase-config.js` | configuração pública do projeto Firebase |
| `js/alenpay.js` | aba AlenPay (usa a ponte `window.FPSA` do `app.js`) |
| `js/interface.js` | interface: sub-abas, sanfonas, movimento, menu ⋯, botão +, Configurações, olho, vibração, skeleton |
| `js/icones.js` | ícones SVG |
| `js/vendor/` | Firebase, pdf.js e SheetJS servidos pelo próprio site (funciona offline) |
| `apps-script/` | script das 7h: e-mail + push das parcelas AlenPay e backup JSON no Drive, lendo do Firebase |
| `firestore.rules` | quem pode ler e gravar (só o dono; o log de auditoria não pode ser editado) |
| `fonts/` | Inter e Outfit (OFL), servidas pelo próprio site |
| `icon-*.png`, `apple-touch-icon.png`, `splash/` | ícones e telas de abertura do iPhone |
| `sw.js` | abre o app na hora e sem internet; avisa quando há versão nova; recebe as notificações push |
| `tests/` | testes dos cálculos e da tela |

## Dados (Firebase)
- `alenbank/meta`: versão, quem salvou por último e a lista de pedaços de cada seção (`alenpay`, `cartao`, `serie`, `historico`, `lanc`, `base`). Só a seção que mudou é gravada.
- `alenbank/meta/log`: uma entrada por salvamento, com as ações e as diferenças (caminho, antes, depois).
- `alenbank/meta/backups`: um backup por dia (guarda 45). O Apps Script também guarda um JSON por dia no Drive (**Financeiro PSA › Backups Firebase**, 60 dias).
- Para testar sem nuvem: abra com `?local` (usa só a cópia do aparelho).

## Dados antigos (Google Drive)
- Arquivo: `financeiro-psa-db.json`, na pasta **Financeiro PSA** do Drive (o nome da pasta e do arquivo continua o antigo para não quebrar a API).
- Backup automático no primeiro salvamento de cada dia, em **Financeiro PSA › Backups**.
- O AlenPay guarda tudo em `alenpay` dentro do mesmo arquivo: `clientes`, `contratos` (com as parcelas, pagamentos, `amort` e `fluxo`), `repor` (reposição e seus movimentos) e `cfg.credor`.
- Datas de cobrança ficam em `cfg` e mudam em **⋯ › Configurações › Datas de cobrança**. Sem `cfg`, valem jan/2027 e dez/2026.

## Testes
```
node tools/montar.mjs            # depois de editar src/app/
node --test tests/calculos.test.mjs
npm install --no-save playwright@1 && npx playwright install chromium
node --test tests/tela.test.mjs
```

## Publicação
Cada commit na `main` que mexe nesses arquivos roda os testes (cálculos e tela) e publica sozinho
(workflow **Publicar do repositório**), carimbando a versão no `sw.js`. A cópia publicada tem o CSS e o JS
minificados (esbuild) e passa de novo pelo teste de tela. Se um teste falhar, nada vai para o ar.
