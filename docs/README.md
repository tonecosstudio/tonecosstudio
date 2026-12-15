# Documentação — índice governante

**Estado verificado em 15/12/2026.** Um tema = um documento governante. Qualquer documento fora desta tabela é histórico (preservado no git) e **não governa**.

**Ordem de leitura:** [README.md](../README.md) (estado e publicação) → [AGENTS.md](../AGENTS.md) (regras de trabalho) → o documento do tema abaixo.

| Tema | Documento governante |
| --- | --- |
| Estado do projeto e como publicar | [../README.md](../README.md) |
| Regras dos agentes neste repo | [../AGENTS.md](../AGENTS.md) |
| Identidade e proveniência do catálogo | [IDENTIDADE-E-PROVENIENCIA-CATALOGO.md](IDENTIDADE-E-PROVENIENCIA-CATALOGO.md) |
| Catálogo público — arquitetura, transporte de mídia e cargas | [CATALOGO-PUBLICO-ARQUITETURA-E-CARGA.md](CATALOGO-PUBLICO-ARQUITETURA-E-CARGA.md) |
| Coletor — integração com o site | [TONART-TELEGRAM-COLLECTOR-INTEGRATION.md](TONART-TELEGRAM-COLLECTOR-INTEGRATION.md) |
| Settings comerciais — guia de aplicação | [TONART-COMMERCIAL-SETTINGS-APLICAR.md](TONART-COMMERCIAL-SETTINGS-APLICAR.md) (+ artefato [TONART-COMMERCIAL-SETTINGS.sql](TONART-COMMERCIAL-SETTINGS.sql)) |
| Regras de Coins, coleções e entrada | Space `sistema-de-coins-tonart` (fora do repo — as regras vivem lá; aqui fica só o guia de aplicação) |
| Personagens e universos | Space `estrutura-do-catalogo-universos-linhas-e-personagens` (fora do repo) |

## Manutenção

- Comportamento mudou → o documento governante muda **no mesmo commit**.
- Documento novo só nasce governante se assumir um tema inteiro desta tabela — e o antigo sai no mesmo commit.
- Histórico, evidências e checkpoints encerrados **não** ficam em pastas dentro do repo: ficam no git e no arquivo do dono, fora do repo.

Nota: `MIGRACAO_CATALOGO_MONOREPO.md` permanece no repo por ora apenas porque o aparato de build ainda o referencia; é um plano **não autorizado e encerrado** — histórico, não governante.
