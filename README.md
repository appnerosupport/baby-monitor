# 👶 Baby Monitor

App para registrar a rotina do bebê (sono, mamadas, fraldas, refeições, remédios, atividades e anotações) no mesmo formato da anotação "ROTINA BENJAMIM" que já era usada no bloco de notas / WhatsApp — com os tempos **TA** e **TS** calculados automaticamente e a rotina compartilhada entre todos que cuidam dele.

- **Endereço do app:** https://appnerosupport.github.io/baby-monitor/
- **Código:** https://github.com/appnerosupport/baby-monitor
- **Documentação técnica:** [docs/TECNICO.md](docs/TECNICO.md)
- **Histórico do que foi feito:** [docs/HISTORICO.md](docs/HISTORICO.md)

---

## 1. Instalar no celular

1. Abra **https://appnerosupport.github.io/baby-monitor/** no navegador do celular.
2. Instale como app:
   - **Android (Chrome):** menu ⋮ → **Instalar app** (ou "Adicionar à tela inicial").
   - **iPhone (Safari):** botão **Compartilhar** → **Adicionar à Tela de Início**.
3. O ícone aparece na tela inicial e o app abre em tela cheia. Funciona **sem internet** — o que for registrado offline sobe sozinho quando a conexão voltar.

## 2. Conectar a família (sincronização)

Sem conectar, os registros ficam **só no aparelho**. Para todos verem a mesma rotina:

| Quem | O que fazer |
|---|---|
| **Primeiro aparelho** | Toque no ícone **📱** no topo → **Criar família na nuvem**. Os registros que já estavam nele sobem para a nuvem. |
| | Toque em **📤 Enviar convite** e mande o link pelo WhatsApp. |
| **Demais aparelhos** | Abra o link do convite → o app abre a tela "Entrar na família" já preenchida → **Entrar na família**. |

- Não precisa de e-mail nem senha. **O link/código é a chave da família** — compartilhe só com quem cuida do bebê.
- Ícone no topo: ☁️ sincronizado · 🔄 enviando · 📴 sem internet (guardado, sobe depois) · ⚠️ problema no código · 📱 só neste aparelho.
- Também dá para colar só o **código** (aparece na tela ☁️) em "Entrar na família".
- **Desconectar este aparelho** (na mesma tela) para de sincronizar; os registros continuam no aparelho e na nuvem.

> ⚠️ **Registros antigos do computador:** o `index.html` aberto como arquivo guarda os dados no navegador do PC, separados do endereço publicado. Para levá-los: abra o arquivo local → **📱 → Criar família na nuvem** → nos celulares, **entre nessa família** pelo convite (não crie outra).

## 3. Usando o app

### Aba ⏱️ Agora
- **Cartão de estado:** "Acordado há (TA)" ou "Dormindo (soneca/noite) há", desde que horas, última mamada, última fralda e sono do dia.
- **Barra da janela de sono** (se configurada em ⚙️): verde → amarela → vermelha conforme o TA se aproxima do limite, com a previsão da próxima soneca.
- **Botão grande Dormiu/Acordou:** um toque registra e alterna.
- **Botões de registro:**

| Botão | Detalhes que pode informar |
|---|---|
| 🤱 Mamá | registra com 1 toque; "+ detalhes": lado, duração |
| 🧷 Fralda (TF) | xixi e/ou cocô |
| 🥣 Refeição | café, almoço, lanche, jantar, fruta (ou escrever); comeu bem / pouco / recusou |
| 🍼 Mamadeira | ml |
| 💊 Remédio | nome/dose — lembra os já usados (ex.: "Adtil e Ferro") |
| 🧸 Atividade | Berço, Tapetinho, Colo, Mesa com mamãe e papai, Passeio, Brincadeira (ou escrever) |
| 🛁 Banho | 1 toque |
| 😢 Choro/cólica | choro, cólica, irritado, gases |
| 🌡️ Temperatura | °C (⚠️ a partir de 37,8) |
| 📝 Anotação | texto livre (ex.: resumo da madrugada) |
| 😴 Dormiu / 🌞 Acordou | como dormiu (no peito, no colo…), por que acordou (fome, cólica…) |

- Todo registro aceita **observação** e **quem estava com ele**.
- **"Registrar como"**: agora, há 5/10/15/30/60 min ou outro horário — para lançar algo que já aconteceu.
- **Últimos registros:** toque para **editar** (inclusive horário) ou **apagar** (toque duas vezes em Apagar).

### Aba 📋 Rotina
- O dia no formato da anotação: linhas de **dormiu/acordou** com etiquetas **TA** (tempo acordado antes de dormir) e **TS** (tempo de sono; sonecas numeradas TS1, TS2…, sono da noite sem número), e os demais registros abaixo.
- Resumo: sonecas e tempo, sono noturno, total, TA médio/máximo, mamadas, xixi, cocô.
- ◀ ▶ navega pelos dias. Toque em qualquer linha para editar.
- **📋 Copiar texto / 📤 Compartilhar:** gera o texto pronto para o WhatsApp:
  ```
  ROTINA BENJAMIM:

  11/11/2026

  09:23 - dormiu
  > TA - 2h23
  10:37 - acordou
  > TS1 - 1h14
  > Mamá - 10:38
  > Almoço - 13:00
  > - Não gostou da cadeirinha...
  ...
  RESUMO:
  - Sonecas: 4 (4h05)
  ```
- **Dados e importação:**
  - **📥 Importar anotação de texto:** cole anotações antigas no formato de sempre; o app reconhece datas, "HH:MM - dormiu/acordou", "> Mamá - 9:07", "> TF (xixi e cocô) - 8:00", "> - observação". TA/TS são recalculados; repetidos são ignorados.
  - **💾 Backup / 📂 Restaurar** (.json) e **⬇ Exportar CSV** (abre no Excel).

### Aba 📊 Indicadores
Médias por dia (hoje, 7 dias, 30 dias, tudo): sono total, sonecas, sono diurno e noturno, duração média e maior soneca, TA médio e maior, mamadas e intervalo entre elas, mamadeira, refeições, xixi, cocô, banhos, remédios, choro/cólica, temperatura máxima. Gráficos dos últimos 14 dias (sono sonecas × noite e mamadas).

### ⚙️ Configurações (valem para toda a família quando conectado)
| Opção | Padrão | Para quê |
|---|---|---|
| Nome do bebê | Bebê | título e texto exportado |
| Quem cuida | Mamãe, Papai | opções de "quem estava com ele" |
| Início do dia da rotina | 05:00 | o dia vai de 05:00 a 05:00 — a madrugada conta no dia anterior |
| Início da noite | 19:00 | sono iniciado depois disso (ou antes do início do dia) é "noite", sem número |
| Janela de sono alvo | 0 (desligado) | ex.: 135 = 2h15 → barra e previsão da próxima soneca |

## 4. Como os tempos são calculados
- **TA** (na linha "dormiu") = horário que dormiu − último "acordou".
- **TS** (na linha "acordou") = horário que acordou − "dormiu" correspondente.
- Sonecas são numeradas pela ordem no dia da rotina; o sono que começa à noite fica sem número.
- Conferido com a anotação de 11/11/2026: todos os TA/TS coincidem (o TS4 17:10→18:27 dá 1h17; na anotação manual estava 1h16).
