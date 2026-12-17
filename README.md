# AlenBank · Digital Bank

App (PWA) de finanças de Patrick Alencar, antes chamado **Financeiro PSA**. Abre no navegador e instala no celular como app.
Os dados ficam num único arquivo no Google Drive, lido e salvo por uma API do Apps Script.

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

## Arquivos

| Arquivo | Conteúdo |
| --- | --- |
| `index.html` | estrutura das telas |
| `css/estilos.css` | todos os estilos num arquivo só, em seções na ordem: base e logo · cor de destaque, ícones, menu ⋯, botão + · superfícies, tipografia, Configurações, indicadores · aba AlenPay |
| `js/icones.js` | ícones SVG |
| `js/calculos.js` | **cálculos puros** (Disponível, patrimônio, juros, parcelas, atrasos, indicadores, CSV), sem tela e sem rede |
| `js/app.js` | dados, telas, formulários, salvamento no Drive e PDFs |
| `js/alenpay.js` | aba AlenPay (usa a ponte `window.FPSA` do `app.js`) |
| `js/ui.js` | sub-abas, seções recolhíveis e "Como funciona" |
| `js/mx.js` | movimento (troca de abas, indicador deslizante) |
| `js/moderno.js` | menu ⋯ e botão + |
| `js/premium.js` | gaveta de Configurações e abas pelo teclado |
| `fonts/` | Inter e Outfit (OFL), servidas pelo próprio site |
| `icon-*.png`, `apple-touch-icon.png` | ícones do app (monograma AB) |
| `sw.js` | abre o app na hora e sem internet; avisa quando há versão nova |
| `tests/calculos.test.mjs` | testes dos cálculos de dinheiro |
| `tests/tela.test.mjs` | abre o app num navegador, passa pelas 4 abas, fecha um contrato AlenPay e falha se aparecer erro |

## Dados (Google Drive)
- Arquivo: `financeiro-psa-db.json`, na pasta **Financeiro PSA** do Drive (o nome da pasta e do arquivo continua o antigo para não quebrar a API).
- Backup automático no primeiro salvamento de cada dia, em **Financeiro PSA › Backups**.
- O AlenPay guarda tudo em `alenpay` dentro do mesmo arquivo: `clientes`, `contratos` (com as parcelas, pagamentos, `amort` e `fluxo`), `repor` (reposição e seus movimentos) e `cfg.credor`.
- Datas de cobrança ficam em `cfg` e mudam em **⋯ › Configurações › Datas de cobrança**. Sem `cfg`, valem jan/2027 e dez/2026.

## Testes
```
node --test tests/calculos.test.mjs
npm install --no-save playwright@1 && npx playwright install chromium
node --test tests/tela.test.mjs
```

## Publicação
Cada commit na `main` que mexe nesses arquivos roda os testes (cálculos e tela) e publica sozinho
(workflow **Publicar do repositório**), carimbando a versão no `sw.js`. A cópia publicada tem o CSS e o JS
minificados (esbuild) e passa de novo pelo teste de tela. Se um teste falhar, nada vai para o ar.
