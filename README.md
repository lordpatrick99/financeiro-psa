# financeiro-psa
Financeiro PA - app (PWA)

## Arquivos
- `index.html` — estrutura das telas
- `css/app.css` — estilos base · `css/moderno.css` — camada v20 (cor de destaque, ícones, menu ⋯, botão +, gráfico do saldo)
- `js/icones.js` — ícones SVG · `js/app.js` — dados, cálculos e telas · `js/ui.js` — sub-abas e ajuda · `js/mx.js` — animações · `js/moderno.js` — menu ⋯, botão + e aviso de nova versão
- `fonts/` — Inter e Outfit (OFL), servidas pelo próprio site
- `sw.js` — abre o app na hora e sem internet; avisa quando há versão nova

## Publicação
Cada commit na `main` que mexe nesses arquivos publica sozinho (workflow **Publicar do repositório**), carimbando a versão no `sw.js`.
