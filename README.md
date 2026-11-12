# Baby Monitor

App (PWA) para registrar a rotina do bebê: sono (TA/TS calculados automaticamente, sonecas numeradas), mamadas, fraldas, refeições, remédios, atividades e anotações. Exporta o dia no formato de texto "ROTINA …" para compartilhar no WhatsApp e importa anotações antigas.

- Funciona offline e pode ser instalado na tela inicial do celular.
- Sincroniza entre os aparelhos da família pelo Supabase (código secreto da família, sem login).

Arquivos: `index.html` (interface), `core.js` (cálculos/exportação/importação), `sync.js` (sincronização), `sw.js` + `manifest.webmanifest` (PWA).
