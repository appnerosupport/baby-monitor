# Histórico — o que foi feito e configurado

## 12/11/2026

### 1. App reformulado para o formato da anotação "ROTINA"
- Ponto de partida: `index.html` já existente (Baby Monitor v1 — registros simples, resumo e indicadores). Salvo como `index.v1-backup.html`.
- Lógica separada em `core.js` (testável): TA/TS automáticos, sonecas numeradas, noite × soneca, dia da rotina configurável, exportação no formato "ROTINA …" e importação de anotações em texto.
- Nova interface em 3 abas (Agora / Rotina / Indicadores), botão único Dormiu/Acordou, novos tipos (Fralda TF com xixi/cocô, Refeição, Atividade, Choro/cólica), observação e "quem estava com ele" em todos os registros, edição e exclusão, janela de sono alvo, configurações.
- Compatível com os dados da v1 (mesma chave `babymonitor.v1`; tipos antigos `xixi`/`coco` continuam contando).
- PWA: `manifest.webmanifest`, `icon.svg`, `sw.js` (offline).
- Validado com a anotação real de 11/11/2026 — TA/TS conferem.
- Bugs corrigidos durante os testes: bloco `RESUMO:` sendo reimportado como observação; intervalo médio entre mamadas em 7/30 dias dando 0 (ordem dos eventos).

### 2. Sincronização na nuvem (Supabase)
- Criado o projeto **`baby-monitor`** (ref `fxsytrnrsswbfxblavmj`, região `sa-east-1`, plano gratuito) na organização existente. Os outros 4 projetos (pausados) não foram tocados.
- Migration `baby_monitor_sync` aplicada (cópia em `supabase/migrations/20261112205958_baby_monitor_sync.sql`): tabelas `families` e `events`, RLS sem acesso direto, funções `bm_create_family`, `bm_pull`, `bm_push`, `bm_set_cfg`.
- Modelo escolhido: **sem login, código secreto da família + link de convite**; local-first; conflitos por "última edição vence"; Realtime broadcast para atualização instantânea.
- `sync.js` criado e integrado ao `index.html` (ícone de status no topo, tela "Sincronização da família").
- Testes contra a API real (2 aparelhos simulados + fluxo pela tela). Bug corrigido: "Sincronizar agora" podia terminar antes de enviar tudo.
- Famílias de teste apagadas do banco.

### 3. Publicação (GitHub Pages)
- Conta `appnerosupport` adicionada ao GitHub CLI (`gh auth login --web`, feito pelo usuário).
- Repositório Git local criado (branch `main`, `.gitignore` excluindo o backup v1).
- Repositório público **`appnerosupport/baby-monitor`** criado e enviado.
- GitHub Pages ativado (branch `main`, raiz) → **https://appnerosupport.github.io/baby-monitor/** — todos os arquivos respondendo 200.
- Conta ativa do `gh` devolvida para `engarqwagner`.

### 4. Documentação
- `README.md` (guia de uso), `docs/TECNICO.md` (arquitetura, banco, sincronização, hospedagem, manutenção), este histórico e a cópia do SQL.

## Pendências / próximos passos sugeridos
- Criar a família no primeiro aparelho e enviar o convite (passo do usuário).
- Levar os registros antigos do computador: abrir o `index.html` local → 📱 → Criar família; nos celulares, entrar nessa família.
- Ícones PNG (192/512 px) para melhorar a instalação no iPhone, que não usa o ícone SVG na tela inicial.
