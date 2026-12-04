# IntegraÃ§Ã£o OrdaX MCP

O coletor expÃµe uma interface de automaÃ§Ã£o local por linha de comando, com retorno JSON. O OrdaX MCP deve operar por esse contrato e nÃ£o pela janela do navegador.

## Regra de operaÃ§Ã£o

- Executar comandos no computador autorizado por `computer_terminal_exec`, com `cwd` igual Ã  raiz deste projeto.
- NÃ£o usar cliques, captura de tela, foco de janela ou teclado para controlar o coletor.
- NÃ£o presumir que uma operaÃ§Ã£o foi concluÃ­da pelo texto do comando: exigir `ok: true` no JSON e consultar `status` novamente para confirmar o estado.
- Para links privados, confirmar antes que a conta Telegram esteja autenticada e que o usuÃ¡rio tenha acesso ao grupo.
- A API ID/API Hash e a autenticaÃ§Ã£o inicial permanecem no fluxo local protegido pelo Windows. NÃ£o enviar credenciais Telegram em argumentos de terminal ou logs.

## Descoberta do contrato

O host publica `GET /mcp/manifest` com protocolo, transporte e comandos disponÃ­veis. O CLI obtÃ©m o token por `GET /api/mcp/bootstrap`, rota restrita a loopback e sem cabeÃ§alho `Origin`. NÃ£o lÃª HTML, nÃ£o inspeciona DOM e nÃ£o depende de navegador aberto.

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

Cada chamada imprime um Ãºnico objeto JSON. Em erro, retorna `ok: false`, `code` e `error`, com exit code diferente de zero. `downloads verify` lÃª o ledger SQLite em modo somente leitura e compara os arquivos concluÃ­dos por tamanho e SHA-256. `status` e `diagnose` incluem `readiness` com `can_add_source`, `can_start_monitoring`, `can_download`, `blockers` e `next_action`; `diagnose` tambÃ©m retorna `startup` com estado da tarefa de logon, usuÃ¡rio e aÃ§Ã£o configurada. O MCP nÃ£o precisa inferir etapas olhando a tela. O CLI obtÃ©m um token temporÃ¡rio no bootstrap local restrito a loopback e chama a API apenas em `127.0.0.1`; nÃ£o lÃª nem imprime o arquivo DPAPI de credenciais.

O host continua sendo um processo independente. O MCP pode consultar, cadastrar e controlar fontes sem abrir o painel, sem manter o navegador em primeiro plano e sem depender da estrutura visual da pÃ¡gina.

## Regras de isolamento multi-fonte

- O mesmo grupo/tÃ³pico Ã© idempotente: cadastrar novamente o link reutiliza o mesmo registro e a pasta jÃ¡ atribuÃ­da.
- Fontes diferentes nÃ£o compartilham diretÃ³rio. Quando os nomes legÃ­veis coincidem, a nova pasta recebe um sufixo baseado no ID do grupo e no ID do tÃ³pico.
- AtualizaÃ§Ãµes de um tÃ³pico sÃ£o direcionadas ao tÃ³pico correspondente quando a mensagem contÃ©m `replyToTopId`; fontes de grupo inteiro continuam recebendo atualizaÃ§Ãµes do grupo.
- O MCP deve verificar `sources list` depois do cadastro e usar `downloads verify` apÃ³s concluir cada lote.


## Biblioteca Supabase e galeria

O host expÃµe comandos MCP para sincronizar e recuperar a biblioteca privada TONART. Eles continuam locais, via CLI/HTTP loopback; nÃ£o precisam de foco de janela nem navegador automatizado.

- `node host/cli.js cloud status`: sessÃ£o, estado da fila, orÃ§amento e contadores da nuvem.
- `node host/cli.js cloud sync start` / `stop`: inicia ou pausa o upload sequencial.
- `node host/cli.js cloud refresh`: atualiza os contadores do Postgres.
- `node host/cli.js gallery page 24`: retorna apenas uma pÃ¡gina de atÃ© 48 ocorrÃªncias, com cursor.
- `node host/cli.js restore status`: mostra o checkpoint e o progresso de recuperaÃ§Ã£o local.
- `node host/cli.js restore start` / `stop`: inicia ou pausa a restauraÃ§Ã£o retomÃ¡vel do Supabase para a pasta local.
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
  "note": "ClassificaÃ§Ã£o validada"
}
```

A biblioteca nÃ£o lista todos os objetos do Storage. A consulta usa Postgres indexado, paginaÃ§Ã£o por cursor e URL assinada apenas para os itens da pÃ¡gina. A restauraÃ§Ã£o baixa um arquivo por vez, verifica SHA-256 e tamanho, grava o progresso no SQLite e pode ser interrompida/reiniciada sem comeÃ§ar do zero.

As operaÃ§Ãµes de Curadoria sÃ£o gravadas localmente e no Supabase. Se a atualizaÃ§Ã£o remota falhar, o estado local permanece Ã­ntegro e a atualizaÃ§Ã£o entra na fila de metadados pendentes para nova tentativa. ExclusÃ£o de duplicaÃ§Ã£o fÃ­sica Ã© limitada a SHA-256 rigorosamente igual; similitude visual nÃ£o autoriza apagar arquivo.

## Formato canÃ´nico WebP e migraÃ§Ã£o local

O download definitivo Ã© WebP. A deduplicaÃ§Ã£o usa SHA-256 do WebP e compartilha o mesmo arquivo entre ocorrÃªncias idÃªnticas. A origem Ã© registrada como metadado; nÃ£o fica uma cÃ³pia JPEG/PNG permanente.

Para migrar o lote histÃ³rico, o host deve estar parado. O migrador recusa execuÃ§Ã£o concorrente:

node host/cli.js host stop
npm run webp:migrate
node host/cli.js host start
node host/cli.js downloads verify 500

Antes de seguir, confira complete=true, failed=0 e pending_unconverted=0. NÃ£o formate o computador atÃ© verificar o upload e a restauraÃ§Ã£o a partir do Supabase.
