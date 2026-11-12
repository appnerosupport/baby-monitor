# Documentação técnica — Baby Monitor

## 1. Visão geral

App web estático (HTML + JavaScript puro, sem build) instalável como **PWA**, hospedado no **GitHub Pages**, com sincronização opcional entre aparelhos via **Supabase** (Postgres + Realtime).

```
 Celular A ──┐                         ┌── GitHub Pages (arquivos estáticos)
             │  localStorage (sempre)  │   appnerosupport.github.io/baby-monitor
             │                         │
             ├── RPC bm_push / bm_pull ──► Supabase (Postgres, sa-east-1)
             │                         │   projeto: baby-monitor
 Celular B ──┘◄── Realtime broadcast "changed" (canal bm-<family_id>)
```

Princípio **local-first**: toda ação grava primeiro no `localStorage` do aparelho e a interface responde na hora; a sincronização roda em segundo plano e tolera ficar offline.

## 2. Arquivos

| Arquivo | Responsabilidade |
|---|---|
| `index.html` | Interface (abas Agora / Rotina / Indicadores), formulários, configurações, tela de sincronização, importação/backup/CSV. CSS e script da UI embutidos. |
| `core.js` | Lógica pura, sem DOM (testável no Node): dia da rotina, pares dormiu→acordou, TA/TS e numeração de sonecas, rótulos, resumo do dia, **exportação** no formato "ROTINA …" e **importação** (parser) de anotações em texto. Exposto como `window.BM`. |
| `sync.js` | Sincronização com o Supabase: fila de pendências, push/pull, resolução de conflitos, Realtime, criar/entrar/sair da família. Exposto como `window.BMSync`. |
| `sw.js` | Service worker: cache offline (rede primeiro, cache como reserva). Ignora requisições ao Supabase. Versão do cache: `babymonitor-v3`. |
| `manifest.webmanifest`, `icon.svg` | Metadados de instalação do PWA. |
| `supabase/migrations/20261112205958_baby_monitor_sync.sql` | SQL aplicado no banco (cópia versionada). |
| `index.v1-backup.html` | Versão anterior do app (fora do Git via `.gitignore`). |

## 3. Modelo de dados local (`localStorage`)

| Chave | Conteúdo |
|---|---|
| `babymonitor.v1` | `{ name, cfg, cfgMtime, events: [...] }` — **mesma chave da versão 1**, então dados antigos continuam válidos. |
| `babymonitor.sync` | `{ secret, familyId, since, pending: {id:1}, tombs: {id:mtime}, cfgDirty }` |
| `babymonitor.aba` | última aba aberta |

**Evento:** `{ id, type, ts, extra, mtime }`
- `ts` = horário do acontecimento (ms); `mtime` = horário da última edição (ms) — usado para resolver conflitos.
- `type`: `dormiu`, `acordou`, `mamou` (Mamá), `mamadeira`, `fralda`, `comeu` (Refeição), `remedio`, `atividade`, `banho`, `chorou` (Choro/cólica), `febre` (Temperatura), `nota`; legados `xixi`, `coco`.
- `extra` (conforme o tipo): `lado`, `min`, `ml`, `conteudo` (`["xixi","cocô"]`), `refeicao`, `aceitou`, `nome`, `qual`, `tipo`, `temp`, `como`, `motivo`, `quem`, `nota`.

**cfg:** `{ name, caregivers[], dayStartH (5), nightStartH (19), wakeWindowMin (0) }`

## 4. Regras de cálculo (`core.js`)
- **Dia da rotina:** de `dayStartH` até o mesmo horário do dia seguinte (`dayStart`, `shiftDay`).
- **Noite:** sono que começa às `nightStartH` ou depois, ou antes de `dayStartH` (`isNight`).
- **Intervalos de sono:** cada `dormiu` casa com o próximo `acordou`; `dormiu` repetido sem `acordou` é ignorado; sono aberto vai até "agora".
- **TA** = `dormiu.ts − último acordou.ts`; **TS** = `acordou.ts − dormiu.ts`; sonecas diurnas numeradas por dia da rotina (`annotate`).
- **Resumo do dia** (`daySummary`): sono diurno/noturno recortado na janela do dia, nº de sonecas, TA médio/máx, mamadas, ml, xixi, cocô, refeições.
- **Importação** (`parseNote`): reconhece data `dd/mm/aaaa`, linhas `HH:MM - dormiu|acordou`, `> Nome - HH:MM` (classificado por palavras-chave: mamá, TF/fralda, banho, almoço/jantar…, choro/cólica, remédio/adtil/ferro…, senão atividade), `> - texto` (observação do registro anterior), texto solto (anotação). Linhas `TA`/`TS` e o bloco `RESUMO:` são ignorados (recalculados). Horário que "volta" mais de 12 h avança para o dia seguinte (ex.: 20:45 → 00:27).

## 5. Supabase

| Item | Valor |
|---|---|
| Projeto | `baby-monitor` — ref `fxsytrnrsswbfxblavmj` |
| Região | `sa-east-1` (São Paulo) |
| Organização | a mesma dos demais projetos (plano gratuito) |
| URL da API | `https://fxsytrnrsswbfxblavmj.supabase.co` |
| Chave usada no app | **publishable** (`sb_publishable_…`, em `sync.js`) — pública por natureza |
| Criado em | 12/11/2026 |

### 5.1 Tabelas
- **`families`**: `id uuid`, `secret text unique` (código da família), `cfg jsonb`, `cfg_mtime bigint`, `cfg_updated_at`, `created_at`.
- **`events`**: PK (`family_id`, `id`), `type`, `ts bigint`, `extra jsonb`, `deleted bool`, `mtime bigint`, `updated_at timestamptz` (cursor do pull). Índice em (`family_id`, `updated_at`). `on delete cascade` a partir de `families`.

### 5.2 Segurança
- **Sem login.** A posse do código secreto (24 bytes aleatórios, base64url, 32 caracteres) dá acesso à família.
- RLS **ligado e sem policies** + `revoke all` para `anon`/`authenticated`: **não há acesso direto às tabelas** pela API (testado: `permission denied for table events`).
- Todo acesso passa por funções `SECURITY DEFINER` com `search_path` fixo, que validam o código:

| Função (RPC) | O que faz |
|---|---|
| `bm_create_family(p_cfg)` → `text` | cria família e devolve o código secreto |
| `bm_pull(p_secret, p_since)` → `jsonb` | devolve `family_id`, `server_time`, `cfg`, `cfg_mtime` e eventos com `updated_at > p_since` (todos se nulo) |
| `bm_push(p_secret, p_events)` → `int` | upsert em lote (máx. 2000); só sobrescreve se `mtime` recebido ≥ atual |
| `bm_set_cfg(p_secret, p_cfg, p_mtime)` | atualiza configurações se `p_mtime` ≥ atual |
| `bm_family_id(p_secret)` | interna (sem `execute` público) |

- Limites de entrada: `id` 1–64 caracteres, `type` 1–32, `extra`/`cfg` até 5000 caracteres.
- O *Security Advisor* do Supabase aponta "RLS sem policy" (INFO) e "função SECURITY DEFINER executável por anon/authenticated" (WARN) — **ambos intencionais** neste modelo.
- Risco aceito: qualquer pessoa pode criar famílias novas (sem acesso às existentes). Quem tem o link de convite tem acesso total à família — tratar como senha.

### 5.3 Realtime
Canal **broadcast** público `bm-<family_id>`, evento `changed`, sem conteúdo. Serve só de "campainha": ao receber, o aparelho faz `bm_pull`. Biblioteca `@supabase/supabase-js@2.45.4` carregada sob demanda do jsDelivr; se falhar, o app segue com sincronização periódica.

## 6. Algoritmo de sincronização (`sync.js`)
1. Toda alteração local define `mtime = Date.now()` e marca o `id` em `pending` (exclusão: registra em `tombs` com o mtime). Agenda sync em 400 ms.
2. **syncNow** (uma rodada por vez; chamadas durante uma rodada encadeiam uma nova e aguardam):
   - envia pendências via `bm_push` (lotes de 500) e `bm_set_cfg` se a configuração mudou;
   - em falha, devolve tudo para `pending` (nada se perde) e mostra 📴/⚠️;
   - `bm_pull` desde `since − 2 min` (folga contra relógios/transações concorrentes; aplicar de novo é idempotente);
   - aplica remotos com **last-write-wins por `mtime`**: só aplica se o remoto for mais novo que a cópia local (ou a lápide); `deleted` remove localmente; configurações remotas só se mais novas e sem alteração local pendente;
   - grava `since = server_time`, assina o Realtime e, se enviou algo, faz broadcast `changed`.
3. Gatilhos: alteração local, abrir/voltar ao app, evento `online`, a cada 30 s com o app visível, broadcast de outro aparelho.
4. **Criar família:** `bm_create_family` + marca todos os eventos locais como pendentes.
   **Entrar:** valida o código (`bm_pull`), opcionalmente apaga ou mantém os locais (marcando-os como pendentes), zera `cfgMtime` para a configuração da família prevalecer.
   **Link de convite:** `…/index.html#familia=<código>`; ao abrir, o app limpa o hash da URL e abre a tela "Entrar na família".

## 7. Hospedagem (GitHub Pages)

| Item | Valor |
|---|---|
| Conta GitHub | `appnerosupport` |
| Repositório | `appnerosupport/baby-monitor` (público — necessário para Pages gratuito; não contém dados) |
| Pages | branch `main`, pasta `/` → https://appnerosupport.github.io/baby-monitor/ |
| Login no terminal | `gh` com 3 contas; **ativa por padrão: `engarqwagner`**; `appnerosupport` adicionada via `gh auth login --web` |

### Publicar uma atualização
```bash
gh auth switch --hostname github.com --user appnerosupport
git add -A && git commit -m "…" && git push
gh auth switch --hostname github.com --user engarqwagner
```
- O Pages publica em ~1 min. Ao mudar arquivos do app, **incremente `CACHE` em `sw.js`** (`babymonitor-v4`…) para forçar a atualização do cache.
- Os aparelhos pegam a versão nova na próxima abertura com internet (estratégia rede-primeiro).

## 8. Testes realizados
- **Lógica (`core.js`, Node):** importação da anotação real de 11/11/2026 (34 eventos) → exportação: todos os TA/TS iguais aos manuais (exceto TS4, onde a anotação manual tinha erro de 1 min). Ida e volta exportar → importar → exportar sem perdas (exceto o TS da noite anterior, fora do texto). Bloco `RESUMO:` não é reimportado.
- **Interface (Edge headless):** renderização das 3 abas com dados reais; sem estouro horizontal a 400 px.
- **Banco (API real):** criar família, push, LWW (edição mais antiga ignorada), código inválido → `P0002`, acesso direto à tabela negado.
- **Sincronização (2 aparelhos simulados, API real):** entrar na família, propagação de novo registro, conflito de edição (vence o mais recente), propagação de exclusão. Bug encontrado e corrigido: `syncNow` retornava antes de concluir quando já havia uma rodada em andamento.
- **Fluxo pela tela:** botão 📱 → Criar família → status ☁️ → registro de Mamá enviado (0 pendentes).
- Famílias de teste foram apagadas do banco depois.

## 9. Manutenção e operação
- **Plano gratuito do Supabase pausa projetos sem uso** por ~1 semana. O app continua funcionando offline e o ícone mostra 📴; reative em *supabase.com → projeto baby-monitor → Restore*. Com uso diário isso não deve ocorrer.
- **Mudanças no banco:** crie nova migration em `supabase/migrations/` e aplique no projeto `fxsytrnrsswbfxblavmj`.
- **Consultas úteis (SQL Editor):**
  ```sql
  select f.created_at, f.cfg->>'name' nome, count(e.*) eventos
    from families f left join events e on e.family_id = f.id group by f.id;
  select type, count(*) from events where not deleted group by type;
  ```
- **Trocar o código de uma família (convite vazou):** gerar novo secret no SQL e reconectar os aparelhos:
  ```sql
  update families set secret = translate(encode(extensions.gen_random_bytes(24),'base64'),'+/=','-_')
   where id = '<family_id>' returning secret;
  ```
- **Backup:** botão 💾 no app (JSON completo) — os dados também ficam no Supabase.
