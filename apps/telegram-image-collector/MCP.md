# Integração OrdaX MCP

O coletor expõe uma interface de automação local por linha de comando, com retorno JSON. O OrdaX MCP deve operar por esse contrato e não pela janela do navegador.

## Identidade canonica e vinculo de projeto

- Repositorio canonico: `tonecosstudio/tonart-telegram-image-collector`.
- Remote `origin`: `https://github.com/tonecosstudio/tonart-telegram-image-collector.git`.
- Workspace esperado neste computador: `C:\Users\ordax\Documents\GitHub\telegram-image-collector`.
- Esta interface local (CLI + loopback) e a identidade DPAPI da maquina nao substituem o registro de projeto do OrdaX Platform.
- Para continuidade com escopo de projeto, o repositorio GitHub exato deve estar vinculado a um projeto OrdaX canonico e aparecer em `repository_catalog`. So entao usar `project_briefing`, `continuity_state` ou handoff desse projeto.
- Nao registrar apenas o slug local, nao criar um segundo projeto/registro e nao usar um projeto diferente como substituto. Se o catalogo estiver vazio ou retornar `owner_project_scope_not_found`, interromper o fluxo de continuidade e resolver o vinculo pela autoridade de projeto do OrdaX Platform.

## Regra de operação

- Executar comandos no computador autorizado por `computer_terminal_exec`, com `cwd` igual à raiz deste projeto.
- Não usar cliques, captura de tela, foco de janela ou teclado para controlar o coletor.
- Não presumir que uma operação foi concluída pelo texto do comando: exigir `ok: true` no JSON e consultar `status` novamente para confirmar o estado.
- Para links privados, confirmar antes que a conta Telegram esteja autenticada e que o usuário tenha acesso ao grupo.
- A API ID/API Hash e a autenticação inicial permanecem no fluxo local protegido pelo Windows. Não enviar credenciais Telegram em argumentos de terminal ou logs.

## Descoberta do contrato

O host publica `GET /mcp/manifest` com protocolo, transporte e comandos disponíveis. O CLI obtém o token por `GET /api/mcp/bootstrap`, rota restrita a loopback e sem cabeçalho `Origin`. Não lê HTML, não inspeciona DOM e não depende de navegador aberto.

```powershell
node host/cli.js host start
node host/cli.js startup install
node host/cli.js startup status
node host/cli.js manifest
node host/cli.js diagnose
node host/cli.js status
node host/cli.js sources list
node host/cli.js source add "https://t.me/c/<grupo>/<topico>"
node host/cli.js source add "https://t.me/c/<grupo>/<topico>" --no-history
node host/cli.js source pause <source-id>
node host/cli.js source resume <source-id>
node host/cli.js source disable <source-id>
node host/cli.js monitor start
node host/cli.js monitor stop
node host/cli.js logs 50
node host/cli.js downloads verify 500
node host/cli.js folder set "C:\Users\ordax\Pictures\Telegram Posts"
node host/cli.js host stop
node host/cli.js startup remove
```

## Contrato JSON

Cada chamada imprime um único objeto JSON. Em erro, retorna `ok: false`, `code` e `error`, com exit code diferente de zero. `downloads verify` lê o ledger SQLite em modo somente leitura e compara os arquivos concluídos por tamanho e SHA-256. `status` e `diagnose` incluem `readiness` com `can_add_source`, `can_start_monitoring`, `can_download`, `blockers` e `next_action`; `diagnose` também retorna `startup` com estado da tarefa de logon, usuário e ação configurada. O MCP não precisa inferir etapas olhando a tela. O CLI obtém um token temporário no bootstrap local restrito a loopback e chama a API apenas em `127.0.0.1`; não lê nem imprime o arquivo DPAPI de credenciais.

O host continua sendo um processo independente. O MCP pode consultar, cadastrar e controlar fontes sem abrir o painel, sem manter o navegador em primeiro plano e sem depender da estrutura visual da página.

## Regras de isolamento multi-fonte

- O mesmo grupo/tópico é idempotente: cadastrar novamente o link reutiliza o mesmo registro e a pasta já atribuída.
- Fontes diferentes não compartilham diretório. Quando os nomes legíveis coincidem, a nova pasta recebe um sufixo baseado no ID do grupo e no ID do tópico.
- Atualizações de um tópico são direcionadas ao tópico correspondente quando a mensagem contém `replyToTopId`; fontes de grupo inteiro continuam recebendo atualizações do grupo.
- O MCP deve verificar `sources list` depois do cadastro e usar `downloads verify` após concluir cada lote.


## Biblioteca Supabase e galeria

### Autenticacao de maquina

- O host usa primeiro a identidade de maquina TONART armazenada em `secrets.dpapi` e a envia apenas no cabecalho `x-tonart-collector-token` para a Edge Function `tonart-collector-agent`. O servidor valida o hash do token no registro de credenciais; o token bruto nao fica no banco.
- Com identidade valida e escopos `read`, `sync`, `restore` e `curate`, o OrdaX MCP pode operar a biblioteca sem pedir login manual Supabase.
- Nunca imprimir, copiar, exportar ou commitar `secrets.dpapi` ou o token. Nao procurar credenciais em logs nem contornar erro de autenticacao.
- Se a identidade faltar, expirar ou for revogada, interromper e reportar `cloud_machine_auth_required` / `unauthorized`. A provisionacao de uma identidade nova e um gate administrativo de seguranca; o repositorio ainda nao possui fluxo self-service de emissao e instalacao. Nao presumir que formatar/trocar de computador mantem a identidade.

O host expõe comandos MCP para sincronizar e recuperar a biblioteca privada TONART. Eles continuam locais, via CLI/HTTP loopback; não precisam de foco de janela nem navegador automatizado.

- `node host/cli.js cloud status`: sessão, estado da fila, orçamento e contadores da nuvem.
- `node host/cli.js cloud sync start` / `stop`: inicia ou pausa o upload sequencial.
- `node host/cli.js cloud refresh`: atualiza os contadores do Postgres.
- `node host/cli.js gallery page 24`: retorna apenas uma página de até 48 ocorrências, com cursor.
- `node host/cli.js restore status`: mostra o checkpoint e o progresso de recuperação local.
- `node host/cli.js restore start` / `stop`: inicia ou pausa a restauração retomável do Supabase para a pasta local.
- `node host/cli.js curate <occurrence-id> <json>`: registra a curadoria e organiza o arquivo local, exigindo `localId` no JSON.

Exemplo de curadoria:

```json
{
  "localId": "ID_LOCAL_DA_OCORRENCIA",
  "fileName": "Goku",
  "studio": "Studio",
  "franchise": "Dragon Ball",
  "characterName": "Goku",
  "classificationStatus": "classified",
  "curatedFolder": "Studio/Dragon Ball/Goku",
  "duplicateState": "none",
  "note": "Classificação validada"
}
```

A biblioteca não lista todos os objetos do Storage. A consulta usa Postgres indexado, paginação por cursor e URL assinada apenas para os itens da página. A restauração baixa um arquivo por vez, verifica SHA-256 e tamanho, grava o progresso no SQLite e pode ser interrompida/reiniciada sem começar do zero.

As operações de Curadoria são gravadas localmente e no Supabase. Se a atualização remota falhar, o estado local permanece íntegro e a atualização entra na fila de metadados pendentes para nova tentativa. Exclusão de duplicação física é limitada a SHA-256 rigorosamente igual; similitude visual não autoriza apagar arquivo.

## Formato canônico WebP e migração local

O download definitivo é WebP. A deduplicação usa SHA-256 do WebP e compartilha o mesmo arquivo entre ocorrências idênticas. A origem é registrada como metadado; não fica uma cópia JPEG/PNG permanente.

Para migrar o lote histórico, o host deve estar parado. O migrador recusa execução concorrente:

node host/cli.js host stop
npm run webp:migrate
node host/cli.js host start
node host/cli.js downloads verify 500

Antes de seguir, confira complete=true, failed=0 e pending_unconverted=0. Não formate o computador até verificar o upload e a restauração a partir do Supabase.
