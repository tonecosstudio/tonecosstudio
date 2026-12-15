# AGENTS — regras de trabalho neste repo

Leia primeiro o [README.md](README.md) (estado atual e como publicar) e o documento governante do tema em que for mexer (mapa em [docs/README.md](docs/README.md)). **Um tema = um documento governante.** Em conflito entre documentos, vale o governante do tema com a decisão mais recente registrada; documento antigo não é ordem.

## Autoridades vigentes (divisão do dono, 13/12/2026)

- **Dados** (catálogo, contas, orçamentos): Supabase, projeto `icmtmaakjucmuzxnofkd`.
- **Imagens/mídia:** Cloudflare — Worker `tonecos-catalogo-api` + R2. **Masters do acervo: só no PC do dono.**
- **Hospedagem:** Vercel `tonart-studio-public`, deploy **manual via CLI**. O projeto não tem conexão com o GitHub e religar é estruturalmente impossível — não tentar.
- **Coletor:** repo e app próprios no PC do dono, acessados pelo **Meu PC MCP**. A integração dele com este repo é governada por [docs/TONART-TELEGRAM-COLLECTOR-INTEGRATION.md](docs/TONART-TELEGRAM-COLLECTOR-INTEGRATION.md). A pasta `apps/` deste repo **não** é a casa do coletor.

## Decisão de identidade do catálogo (proprietário, 01/12/2026) — preservada

A cópia pública de um modelo é um **asset ligado ao mesmo `model_id`**, nunca um novo cadastro. SHA-256 idêntico bloqueia duplicidade; mesma origem Telegram (chat + message) reutiliza o vínculo; semelhança visual é só candidato para revisão humana. A decisão completa governa em [docs/IDENTIDADE-E-PROVENIENCIA-CATALOGO.md](docs/IDENTIDADE-E-PROVENIENCIA-CATALOGO.md).

## Proibições atuais

- **Não criar fonte de verdade paralela:** nada de novo "SSOT", checkpoint ou documento de estado fora dos governantes. Mudou um comportamento → atualize o documento governante **no mesmo commit**.
- **Não armazenar mídia no Supabase Storage:** dados sim, imagens não (divisão de 13/12).
- **Segredos nunca** em arquivo, chat ou commit. A `service_role` key só existe no terminal, no ato da operação (ver o guia de settings).
- **Sistemas encerrados não voltam:** o Forge antigo foi descontinuado em 13/12/2026 e o OrdaX MCP está morto — sem contratos, anexos ou fluxos deles neste repo.
- **Sem gambiarra e sem legado novo:** corrigir na causa raiz e atualizar a documentação governante junto.

## Verificação proporcional ao risco

- Mudança de código: testes alvo + `npm run build`. Release: `npm run release:verify`.
- Build vermelho não se empilha: reverta o grupo que quebrou e reporte, em vez de seguir por cima.

Nota histórica: o plano de migração monorepo (`docs/MIGRACAO_CATALOGO_MONOREPO.md`, etapas M0–M6) **não foi autorizado e está encerrado**; não é ordem de trabalho.
