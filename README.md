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
- **Simulador**: empréstimo Price ou SAC (IOF opcional, dias até a 1ª parcela, bem em penhor) ou cartão parcelado de 1x a 12x pela taxa média de mercado (editável). Nada é salvo enquanto só simula.
- **Quanto o banco ganha**: juros da operação, taxa, CET, quanto o mesmo dinheiro renderia no CDI 100% e o ganho acima dele.
- **Empréstimo × CDI 100%**: gráfico do saldo a receber + parcelas reaplicadas no CDI contra o dinheiro parado no CDI.
- **Parcela a parcela**: amortizações extras (reduzir prazo ou parcela) e a tabela completa.
- **Clientes**: cadastro simples (nome, CPF, telefone, e-mail, endereço, renda).
- **Contratos e pagamentos**: só aparece depois de fechar uma simulação com um cliente. Gera o contrato em PDF, registra pagamentos (com multa e mora no atraso) e calcula a quitação antecipada.

## Arquivos

| Arquivo | Conteúdo |
| --- | --- |
| `index.html` | estrutura das telas |
| `css/app.css` | estilos base e logo |
| `css/moderno.css` | cor de destaque, ícones, menu ⋯, botão + |
| `css/premium.css` | superfícies, tipografia, Configurações, indicadores |
| `css/alenpay.css` | aba AlenPay |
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
- O AlenPay guarda tudo em `alenpay` dentro do mesmo arquivo: `clientes`, `contratos` (com as parcelas e pagamentos) e `cfg.credor`.
- Datas de cobrança ficam em `cfg` e mudam em **⋯ › Configurações › Datas de cobrança**. Sem `cfg`, valem jan/2027 e dez/2026.

## Testes
```
node --test tests/calculos.test.mjs
npm install --no-save playwright@1 && npx playwright install chromium
node --test tests/tela.test.mjs
```

## Publicação
Cada commit na `main` que mexe nesses arquivos roda os testes (cálculos e tela) e publica sozinho
(workflow **Publicar do repositório**), carimbando a versão no `sw.js`. Se um teste falhar, nada vai para o ar.
