# financeiro-psa
Financeiro PSA · app (PWA) de Patrick Alencar

## Arquivos
- `index.html` · estrutura das telas
- `css/app.css` · estilos base · `css/moderno.css` · camada v20 (cor de destaque, ícones, menu ⋯, botão +) · `css/premium.css` · camada v23 (superfícies, tipografia, Configurações, indicadores)
- `js/icones.js` · ícones SVG
- `js/calculos.js` · **cálculos puros** (Disponível, patrimônio, juros, parcelas, atrasos, indicadores, CSV), sem tela e sem rede
- `js/app.js` · dados, telas e formulários (usa `calculos.js`)
- `js/ui.js` · sub-abas e ajuda · `js/mx.js` · movimento (só o que tem propósito) · `js/moderno.js` · menu ⋯ e botão + · `js/premium.js` · gaveta de Configurações e abas pelo teclado
- `fonts/` · Inter e Outfit (OFL), servidas pelo próprio site
- `sw.js` · abre o app na hora e sem internet; avisa quando há versão nova
- `tests/calculos.test.mjs` · testes dos cálculos de dinheiro
- `tests/tela.test.mjs` · abre o app num navegador, passa pelas 3 abas e falha se aparecer erro

## Testes
```
node --test tests/calculos.test.mjs
npm install --no-save playwright@1 && npx playwright install chromium
node --test tests/tela.test.mjs
```

## Datas de cobrança
O mês em que os juros começam e o mês a partir do qual o app procura atrasos ficam em `cfg` no arquivo de dados
(`financeiro-psa-db.json`) e são alterados em **⋯ › Configurações › Datas de cobrança**. Sem `cfg`, valem jan/2027 e dez/2026.

## Publicação
Cada commit na `main` que mexe nesses arquivos roda os testes (cálculos e tela) e publica sozinho (workflow **Publicar do repositório**),
carimbando a versão no `sw.js`.
