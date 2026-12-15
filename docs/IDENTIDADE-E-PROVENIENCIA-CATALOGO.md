# TONART — Identidade, proveniência e cópias do catálogo

**Decisão do proprietário: 01/12/2026.** Este é o documento governante de identidade e proveniência do catálogo (mapa de fontes únicas em `docs/README.md`). Cláusulas de autoridade alinhadas em 15/12/2026 ao corte de 13/12/2026 (dados no Supabase, mídia no Cloudflare) — a decisão em si não mudou.

## Decisão central

O catálogo público mantém uma **cópia física própria** dos WebPs selecionados do acervo dos estúdios. A duplicação de arquivo entre acervo interno e catálogo é intencional. A duplicação de cadastro/modelo não é: a cópia pública e o WebP do estúdio pertencem à mesma identidade canônica de modelo.

O WebP renomeado permanece no acervo do estúdio. A cópia pública fica organizada por categoria/franquia/personagem/modelo/variante, não por estúdio, e pode receber otimizações próprias sem alterar o arquivo-fonte. Os originais Telegram permanecem intocados.

## Contrato de imagem única no acervo e galeria completa no site — decisão do proprietário (01/12/2026)

**Drive (`G:\Meu Drive\Catalogo\Novos`):** manter uma única imagem representativa/capa por modelo ou galeria. Não colocar as imagens secundárias da galeria em `Novos`, não criar pastas/cadastros de produto a partir delas e não contar cada render como um modelo. As demais vistas permanecem associadas à mesma identidade na Curadoria e nos assets de origem. Na Wicked, os 527 WebPs secundários mapeados são complementos de 321 galerias, não 527 produtos faltantes; os 803 registros continuam com uma imagem principal cada.

**Site TONART:** manter uma única ficha/model_id nas fichas online (Supabase, desde o corte de 13/12/2026) para a escultura. No R2 e na relação de imagens já existente, manter a capa (`cover`) e todas as imagens de galeria (`gallery`) autorizadas, cada uma ligada ao mesmo model_id. Cards/listagens mostram somente a capa; a página de detalhe carrega a galeria completa pela rota de leitura do Worker (`api/models/:slug/images`), respeitando `gallery_version`, `image_count` e paginação. A área Telegram usa o endpoint de estúdios do mesmo Worker/R2, não um segundo catálogo.

**Anti-divergência:** validar identidade do modelo, versão da galeria, total esperado, IDs únicos, vínculo da capa e continuidade da paginação. Se a resposta divergir, falhar fechado e sinalizar a inconsistência; nunca inventar imagem, aceitar total parcial como completo ou transformar uma foto secundária em produto. Corrigir pelo fluxo e pelos owners canônicos existentes (app do coletor → exportação e carga governadas → Supabase/R2), sem sincronizador, banco, Worker ou escrita SQL paralelos. Drive é projeção/acervo de consulta, não escritor da identidade online.

## Organização por finalidade

Estrutura-alvo para a gestão interna:

- **01 — ACERVO DOS ESTÚDIOS**: WebPs de trabalho separados por estúdio.
- **02 — REFERÊNCIAS DOS ESTÚDIOS**: JPGs de referência separados por estúdio; nunca misturar com a contagem ou a pasta dos WebPs.
- **03 — CATÁLOGO PÚBLICO**: cópias publicáveis organizadas pela taxonomia do produto, sem pastas de estúdio na navegação.
- **04 — AUDITORIA**: recibos de renomeação, cópia, movimentação, hashes e reconciliação.

Esta é a estrutura-alvo. A atualização documental não significa que essas pastas já foram criadas ou que arquivos foram movidos.

## Identidade e proveniência

Cada modelo/escultura possui um model_id estável e único. Um modelo pode ter múltiplas fontes, variantes e assets relacionados. A cópia do catálogo é um asset adicional ligado ao mesmo model_id e ao WebP-fonte; nunca um novo cadastro só por ser uma cópia.

Mapear e reutilizar os campos/relacionamentos existentes nas autoridades canônicas. Metadados mínimos:

| Campo | Finalidade |
|---|---|
| model_id | Identidade única e estável do modelo |
| studio_id / studio_name | Estúdio de origem e nome de crédito |
| source_asset_id | Vínculo com o WebP do acervo |
| origin_chat_id / origin_message_id | Proveniência Telegram, quando aplicável |
| variant / edition | Distinguir versões e variantes |
| asset_role | Original Telegram, WebP do estúdio, JPG referência, cópia pública ou derivado |
| storage_key / path | Localização técnica do asset |
| filename / format | Nome e formato do arquivo |
| source_sha256 | Hash do arquivo-fonte |
| catalog_sha256 | Hash da cópia pública |
| derived_from | Relação da cópia/derivado com o asset de origem |
| processing_version | Identificar otimização ou transformação, se houver |

Os nomes acima são **campos conceituais a mapear**, não uma ordem para criar colunas ou tabelas com esses nomes. O app do coletor (SQLite) continua autoridade editorial local; o Supabase é a autoridade das fichas online desde o corte de 13/12/2026; R2/Worker continuam autoridade das mídias online. Não criar outro banco, catálogo, Worker, publicador ou SSOT.

## Prevenção de duplicidade para IA e sistema

Antes de criar ficha, importar ou copiar mídia, consultar os registros existentes:

1. SHA-256 idêntico: mesmo arquivo; não copiar novamente.
2. Mesma origem Telegram (chat_id + message_id): reutilizar vínculo, exceto quando evidência provar assets distintos dentro da mesma mensagem/álbum.
3. Mesmo model_id: reutilizar ficha; adicionar fonte, variante ou asset conforme necessário.
4. Nome/personagem iguais: apenas critérios de busca, nunca prova suficiente.
5. Similaridade visual: candidato de duplicidade para revisão humana; não fundir automaticamente.
6. Mesmo personagem pode ter esculturas distintas; preservar modelos, versões, variantes e ângulos realmente diferentes.

A IA deve procurar por identidade, fonte, variante, hash e imagens antes de propor cadastro. Deve retornar correspondências prováveis com evidências e distinguir duplicata exata de possível semelhança. A decisão editorial permanece no fluxo canônico.

## Interface pública

A listagem deve permanecer limpa: imagem, título e taxonomia do produto. Na ficha/detalhe, mostrar discretamente a atribuição confirmada, por exemplo **“Fonte: Wicked Studio”**. Não exibir IDs internos, hashes, caminhos, message_id ou detalhes de armazenamento. A fonte não vira categoria/filtro público sem decisão de produto separada. Crédito não significa licença ou aprovação de direitos.

## Contrato de cópia

A operação deve ser idempotente: consultar identidade e assets; validar estado editorial, autorização e visibilidade; copiar para o destino; verificar hash (ou validar explicitamente a derivação); registrar o vínculo de proveniência; só então marcar concluído. Falha em qualquer etapa não cria modelo duplicado nem publica conteúdo. A otimização do catálogo nunca altera o WebP-fonte do estúdio.

## Estado físico conhecido — 01/12/2026

- Organização: G:\Meu Drive\TONART - Gestão interna\00 - WEBP EM ORGANIZAÇÃO.
- Inventário anteriormente conferido: 479 WebPs no conjunto dos estúdios; 72 WebPs na pasta Wicked.
- C:\Users\ordax\Documents\TONART-Telegram-Import\espelho-telegram\curadoria-local\modelos-revisados\Wicked contém 550 JPGs de referência e zero WebPs. Esses 550 arquivos não são WebPs pendentes.
- Os 72 WebPs Wicked estavam renomeados, com 72 linhas no recibo e sem divergência de hash na última conferência. Isso não comprova que todos os WebPs Wicked da origem Telegram foram encontrados.

## Próxima execução

1. Inspecionar schema real da Curadoria SQLite e contratos D1/R2; mapear campos e vínculos existentes sem escrever.
2. Entregar matriz de mapeamento: modelo ↔ fonte/estúdio ↔ asset-fonte ↔ cópia pública ↔ hashes.
3. Definir preflight de duplicidade (hash, origem, identidade e candidatos visuais).
4. Estruturar as pastas por finalidade, preservando originais e validando cada movimentação.
5. Implementar a cópia idempotente e o crédito discreto no detalhe, reutilizando owners e publicadores existentes; testar antes de qualquer publicação.

## Limites

Esta decisão não autoriza migrations, escrita direta em SQLite/D1, alteração de R2, publicação em massa, mudança de direitos ou abertura de indexação. A implementação deve usar os contratos e owners existentes, após inspeção e autorização apropriada.
