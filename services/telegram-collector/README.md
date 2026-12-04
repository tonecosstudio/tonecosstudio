# Telegram Image Collector

Coletor local para acompanhar grupos e tÃ³picos do Telegram com a conta do prÃ³prio usuÃ¡rio. A interface abre no navegador; o host Node.js permanece executando de forma independente da aba.

## Arquitetura escolhida

- Interface: HTML, CSS e JavaScript servidos em http://127.0.0.1:17640.
- Host: um processo Node.js local, responsÃ¡vel pela conexÃ£o MTProto, autenticaÃ§Ã£o, monitoramento, reconciliaÃ§Ã£o, downloads e banco.
- Telegram: teleproto (MTProto, conta de usuÃ¡rio, atualizaÃ§Ãµes persistentes e download de mÃ­dia).
- Estado: SQLite nativo do Node.js.
- Segredos: API ID, API hash e sessÃ£o criptografados com Windows DPAPI para o usuÃ¡rio atual.
- Sem Electron, Python, bot Telegram, servidor remoto ou serviÃ§os pagos.

## Iniciar

A mÃ¡quina de desenvolvimento jÃ¡ usa Node.js 24. DÃª dois cliques em Iniciar.bat.

Na primeira execuÃ§Ã£o, o script instala teleproto automaticamente. Em seguida, abre o painel no navegador. Fechar o navegador nÃ£o para o host. Use Parar.bat para encerrar o host de forma segura; banco, sessÃ£o e arquivos ficam preservados.

## ConfiguraÃ§Ã£o inicial

1. Abra https://my.telegram.org/apps e crie uma aplicaÃ§Ã£o Telegram para obter api_id e api_hash.
2. Cole os dois valores na tela e clique em Salvar API e conectar.
3. Informe o telefone, o cÃ³digo recebido no Telegram e, quando solicitado, a senha de duas etapas ou o cÃ³digo de e-mail.
4. Adicione links de grupos ou tÃ³picos.
5. Deixe o host executando para receber atualizaÃ§Ãµes e baixar novas imagens.

NÃ£o Ã© preciso editar arquivos de configuraÃ§Ã£o.

## Links suportados

- Grupo/canal pÃºblico: https://t.me/nome_do_grupo.
- Mensagem de grupo pÃºblico: https://t.me/nome_do_grupo/1234.
- Grupo privado: https://t.me/c/<grupo>/<topico>.
- Formato com ID de tÃ³pico e mensagem: https://t.me/c/<grupo>/<topico>/<mensagem>.

Para links privados, a conta autenticada precisa ser membro e o grupo precisa estar presente nos diÃ¡logos acessÃ­veis da conta.

O nome do grupo e do tÃ³pico Ã© recuperado a partir dos dados do Telegram. O formulÃ¡rio solicita apenas o link e a opÃ§Ã£o de histÃ³rico; nÃ£o Ã© preciso digitar o ID do tÃ³pico nem o nome da pasta. Se um link em fÃ³rum nÃ£o revelar a raiz do tÃ³pico, a aplicaÃ§Ã£o bloqueia a inclusÃ£o da sala inteira e pede um link que identifique a conversa com mais precisÃ£o.

## OrganizaÃ§Ã£o dos arquivos

Pasta padrÃ£o: Pictures/Telegram Posts (ou a pasta configurada no painel).

    Grupo - Nome do tÃ³pico/
      Nome da postagem [6451]/
        000006451.jpg
        000006452.png
      Outra postagem [6460]/
        000006460.webp

- Uma pasta por fonte (grupo ou tÃ³pico).
- Uma subpasta por postagem.
- Mensagens com o mesmo grouped_id ficam juntas como Ã¡lbum.
- A legenda vira o nome da pasta, com o ID da primeira mensagem para evitar colisÃµes.
- Apenas fotos e documentos de imagem. VÃ­deos, Ã¡udios e outros documentos sÃ£o ignorados.

## DeduplicaÃ§Ã£o e recuperaÃ§Ã£o

- SQLite registra fonte, postagem, mensagem, caminho, estado, tamanho e SHA-256.
- UNIQUE(source_id, message_id) impede o registro duplicado da mesma imagem na mesma fonte.
- O download vai primeiro para .part; sÃ³ Ã© renomeado depois da gravaÃ§Ã£o.
- Se o processo cair depois de concluir o arquivo mas antes de atualizar o SQLite, a retomada verifica o arquivo existente e confirma o hash sem baixar novamente.
- Falhas sÃ£o registradas com horÃ¡rio de nova tentativa.
- O host recebe atualizaÃ§Ãµes MTProto e faz reconciliaÃ§Ã£o a cada 60 segundos para recuperar mensagens perdidas durante desconexÃµes.
- Desativar uma fonte nÃ£o apaga o histÃ³rico nem os arquivos.

## Armazenamento

Dados do app: %LOCALAPPDATA%/TelegramImageCollector/

- state.sqlite: fontes, postagens, downloads, hashes e logs.
- secrets.dpapi: credenciais e sessÃ£o criptografadas com DPAPI.
- host.log: log do processo host.

NÃ£o compartilhe secrets.dpapi: a sessÃ£o do Telegram Ã© uma credencial de acesso Ã  conta.

## Testes e comandos

    npm install
    npm test
    npm run check
    npm start
    npm run mcp -- host start
    npm run mcp -- diagnose

O processo host fica vinculado apenas a 127.0.0.1, exige token local por sessÃ£o, verifica a origem das requisiÃ§Ãµes e nÃ£o habilita CORS. A interface nÃ£o expÃµe credenciais da API depois de salvas.

## IntegraÃ§Ã£o com OrdaX MCP

O CLI em `host/cli.js` fornece comandos locais com saÃ­da JSON, acionÃ¡veis pelo OrdaX MCP via terminal headless. O host publica um manifesto explÃ­cito em `/mcp/manifest`; o bootstrap de autenticaÃ§Ã£o Ã© restrito a loopback, sem depender de HTML, DOM ou navegador. O MCP pode consultar estado e logs, listar, adicionar, pausar, retomar e desativar fontes, controlar o monitoramento e alterar a pasta de destino.

Exemplos:

    node host/cli.js host start
    node host/cli.js startup install
    node host/cli.js startup status
    node host/cli.js manifest
    node host/cli.js diagnose
    node host/cli.js status
    node host/cli.js sources list
    node host/cli.js source add "https://t.me/c/<grupo>/<topico>"
    node host/cli.js monitor start
    node host/cli.js logs 50
    node host/cli.js downloads verify 500

O CLI tambÃ©m instala/remove a inicializaÃ§Ã£o automÃ¡tica no logon do usuÃ¡rio, inicia e encerra o host sem abrir o painel e verifica arquivos baixados contra o ledger e os hashes SHA-256 sem modificar o banco.

## MÃºltiplas fontes e isolamento

Cada fonte mantÃ©m um diretÃ³rio prÃ³prio. A pasta jÃ¡ atribuÃ­da a uma fonte existente nunca Ã© renomeada ao cadastrar novamente o mesmo link. Se duas fontes diferentes produzirem o mesmo nome de grupo/tÃ³pico, a nova fonte recebe um sufixo estÃ¡vel derivado dos identificadores numÃ©ricos do grupo e do tÃ³pico, evitando colisÃµes entre arquivos de postagens diferentes. AtualizaÃ§Ãµes em tempo real sÃ£o filtradas pelo grupo e, quando o Telegram informa a raiz da mensagem, pelo tÃ³pico correspondente; a reconciliaÃ§Ã£o periÃ³dica continua cobrindo eventos sem raiz identificÃ¡vel. O diagnÃ³stico inclui o estado da tarefa agendada do Windows e confirma a identidade configurada. O comando `diagnose` retorna capacidades, bloqueios e prontidÃ£o de autenticaÃ§Ã£o/monitoramento em JSON. Consulte `MCP.md` para o contrato e as regras de operaÃ§Ã£o.

## Limites honestos da validaÃ§Ã£o

Os testes locais cobrem parsing dos links, sanitizaÃ§Ã£o de nomes, seleÃ§Ã£o de imagens, identificaÃ§Ã£o de tÃ³pico/Ã¡lbum, banco SQLite e deduplicaÃ§Ã£o por ID de mensagem.

O login e a autorizaÃ§Ã£o de download precisam ser verificados com a conta do proprietÃ¡rio e com fontes reais. ProteÃ§Ãµes de salvamento impostas pelo Telegram sÃ£o respeitadas e nÃ£o sÃ£o contornadas.


## Biblioteca privada TONART no Supabase

O coletor possui uma biblioteca privada e separada do catÃ¡logo pÃºblico do site TONART.

- Projeto: `tonecosstudio-site` (Supabase).
- Bucket privado: `tonart-collector-assets`.
- Postgres guarda fontes, postagens, ocorrÃªncias de mensagens, hashes, classificaÃ§Ã£o, estados de sincronizaÃ§Ã£o e auditoria.
- Storage guarda um Ãºnico original por SHA-256. Mensagens/postagens distintas podem apontar para o mesmo asset sem duplicar o arquivo fÃ­sico.
- O acesso exige uma conta cadastrada como administradora TONART. RLS protege as tabelas e o bucket.
- A galeria consulta o Postgres com paginaÃ§Ã£o por cursor (24 imagens por pÃ¡gina) e assina apenas as prÃ©vias da pÃ¡gina atual.
- O upload roda em fila sequencial, valida o arquivo local por SHA-256 e mantÃ©m o original local. Arquivos maiores usam TUS retomÃ¡vel.
- O orÃ§amento preventivo padrÃ£o do app Ã© 800 MiB. Ao atingir o limite, a fila pausa; ela nÃ£o apaga originais locais.

### Identidade gerenciada, sincronização e recuperação

O coletor está integrado a este repositório TONART em services/telegram-collector/. A biblioteca usa o projeto Supabase tonecosstudio-site e o bucket privado tonart-collector-assets; não usa um segundo repositório ou banco e não substitui o catálogo público Worker/D1/R2.

O acesso à biblioteca é provisionado pelo GPT/OrdaX MCP como identidade de máquina, com escopos limitados (sync, restore, read, curate). O host não solicita e-mail ou senha Supabase. O token de máquina é protegido pelo DPAPI do usuário Windows, enquanto o Supabase guarda somente seu SHA-256, escopos, validade, revogação e último uso. A chave service_role permanece exclusivamente na Edge Function TONART; nunca é distribuída ao computador, ao navegador ou ao Git.

O provisionamento é executado pelo OrdaX MCP no computador autorizado usando npm run provision:machine. A saída contém apenas o hash, rótulo, escopos e validade, nunca o token claro. O MCP registra o hash em tonart_collector_machine_credentials usando a integração Supabase já conectada e o host reconecta automaticamente ao atualizar a página. O usuário não precisa digitar credenciais Supabase.

Depois de provisionada a identidade, a seção **Biblioteca na nuvem** apresenta a conexão e permite pausar/retomar sincronização ou restauração. Os uploads são WebP, usam URL assinada de curta duração e retomada TUS para arquivos grandes. A Edge Function verifica o tamanho, MIME, assinatura WebP e SHA-256 antes de confirmar cada objeto.

Na **Galeria / Curadoria** é possível filtrar, paginar, classificar, renomear e registrar duplicações. Cada alteração possui valores anteriores/posteriores na auditoria. Duplicações físicas são removidas somente quando o SHA-256 é idêntico, depois que todas as ocorrências apontam para o arquivo canônico. Imagens apenas parecidas ficam para revisão.

### Reinstalar em outro computador

1. Clone tonecosstudio/tonecosstudio (este repositório TONART).
2. Instale Node.js 24 e execute npm install em services/telegram-collector/.
3. O GPT/OrdaX MCP provisiona uma nova identidade de máquina no Supabase sem pedir login manual; o token local fica protegido pelo DPAPI do novo Windows.
4. Autentique novamente somente a conta Telegram, pois a sessão Telegram anterior também era protegida pelo DPAPI do Windows antigo.
5. Em **Biblioteca na nuvem**, inicie **Restaurar da nuvem para este computador**.

A restauração percorre 24 registros por página, baixa um arquivo por vez, valida SHA-256/tamanho, reaproveita arquivos idênticos já presentes e persiste o checkpoint para retomar após interrupções. A identidade anterior pode ser revogada no Supabase depois de confirmar a nova identidade. Os dados que já foram enviados e confirmados no Supabase permanecem lá.
### Capacidade e custos

O plano Supabase Free conectado tem 1 GB de Storage. O primeiro lote medido no coletor tinha 256 registros, 33,4 MB e 251 hashes Ãºnicos. Uma extrapolaÃ§Ã£o linear aproximada para 100 mil imagens seria 13 GB, mas o volume real dependerÃ¡ dos prÃ³ximos estÃºdios e formatos. Portanto, o plano Free serve para validar o piloto, nÃ£o para armazenar todo o acervo de 100 mil imagens. NÃ£o hÃ¡ upgrade automÃ¡tico nem exclusÃ£o local automÃ¡tica. Aumente o plano/orÃ§amento antes da carga integral.

O catÃ¡logo pÃºblico do site continua usando o fluxo atual Worker/D1/R2. Este bucket Supabase Ã© a biblioteca privada do coletor e da Curadoria, nÃ£o uma migraÃ§Ã£o do catÃ¡logo pÃºblico.

## Formato canÃ´nico da biblioteca

- O coletor converte cada imagem para WebP antes de gravÃ¡-la como arquivo definitivo.
- Fotografias e JPEG usam qualidade WebP 92. PNG com transparÃªncia usa conversÃ£o WebP sem perdas.
- O SHA-256 do WebP Ã© a identidade do arquivo canÃ´nico. OcorrÃªncias idÃªnticas compartilham o mesmo arquivo local e o mesmo objeto privado no Supabase.
- O formato, hash e tamanho recebidos do Telegram permanecem como metadados de procedÃªncia por ocorrÃªncia; o arquivo de origem Ã© temporÃ¡rio e removido somente apÃ³s validar o WebP e registrar o SQLite.
- O bucket e as tabelas da biblioteca aceitam somente WebP.

### Migrar os downloads que jÃ¡ existem

1. Pare o host com: node host/cli.js host stop
2. Execute: npm run webp:migrate
3. Confira complete=true, failed=0 e pending_unconverted=0.
4. Reinicie com: node host/cli.js host start
5. Valide com: node host/cli.js downloads verify 500

O migrador exige o host parado, processa o lote em pÃ¡ginas recuperÃ¡veis e preserva a origem quando nÃ£o consegue validar e registrar o WebP. NÃ£o formate o computador nem remova a pasta local antes de concluir e verificar o envio remoto e uma restauraÃ§Ã£o.
