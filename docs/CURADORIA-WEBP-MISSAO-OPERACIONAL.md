# TONART — Missão de curadoria WebP (atualizada em 01/12/2026)

**Regra de cópia pública:** manter o WebP-fonte na pasta do estúdio e copiar para o catálogo quando selecionado. A cópia pública liga-se ao mesmo model_id e ao asset-fonte por metadados; não criar ficha duplicada. Ver docs/IDENTIDADE-E-PROVENIENCIA-CATALOGO.md.

**Contagem mais recente disponível:** 479 WebPs no conjunto organizado; 72 WebPs em Wicked. Os 550 arquivos da pasta modelos-revisados/Wicked são JPGs de referência, zero WebP. O bloco de contagens Fase A/Fase B abaixo é o checkpoint histórico de 30/11 e não deve ser usado como estado atual de Wicked.

Fase A primeiro: examinar todos os WebP sem nome ou não identificados pelas mensagens. A imagem é a evidência principal; identificar personagem, franquia e estúdio; consultar fonte oficial quando necessário; classificar escultura completa, busto, diorama ou acessório; confirmar no SQLite; renomear somente o WebP de curadoria.

Fase B somente após zerar A: revisar visualmente os WebP que receberam nomes iniciais do Telegram. Não reanalisar mensagens/legendas/álbuns por rotina. Todos os WebP ficam separados por estúdio; desconhecidos em _ESTUDIO_A_IDENTIFICAR.

Rename só com estado confirmado, estúdio, título, variante e referência oficial completos. Guardar ID, SHA original Telegram, SHA físico WebP e nome/caminho anterior e novo. Os dois hashes podem diferir; o SHA físico deve permanecer igual antes/depois do rename. Originais Telegram nunca são movidos, renomeados, convertidos ou excluídos.

Checkpoint: 479 organizados, zero na raiz; Fase A 273 iniciais (2 concluídos, 271 restantes); Fase B 206 iniciais (9 concluídos, 197 restantes, bloqueada até A zerar); 11 renomeados (9 Wicked, 2 StepanovSculpts); 468 sem rename concluído. Recibos: AUDITORIA-MOVIMENTACAO-WEBP-2026-11-30.csv e AUDITORIA-RENOMEACAO-WEBP-2026-11-30.csv.

## Decisão operacional atualizada — cópia pública e proveniência (01/12/2026)

O WebP renomeado permanece no acervo do estúdio. Quando selecionado para o catálogo público, deve ser **copiado** para a árvore do catálogo, organizada por categoria/franquia/personagem/modelo/variante. Essa duplicação física é intencional e não cria um segundo cadastro: a cópia pública deve apontar para o mesmo model_id e para o asset-fonte do estúdio. Atribuição de fonte (ex.: “Fonte: Wicked Studio”) pode aparecer discretamente no detalhe público quando confirmada. IDs internos, hashes e caminhos ficam ocultos.

Antes de copiar, procurar identidade e assets existentes. SHA idêntico impede cópia repetida; mesmo modelo/origem reutiliza a ficha; nome, personagem ou similaridade visual isolados apenas geram candidato para revisão. Não fundir variantes/esculturas distintas. Guardar hash do WebP-fonte e hash da cópia separadamente. Otimizações do catálogo não alteram o arquivo do estúdio. Telegram bruto permanece intocado.

**Contagem corrigida e delimitada (última conferência disponível):** 479 WebPs no conjunto da organização por estúdio; 72 WebPs na pasta Wicked. Os 550 arquivos da pasta curadoria-local/modelos-revisados/Wicked são JPGs de referência (zero WebP), não WebPs restantes. Os 72 arquivos Wicked estavam renomeados, com 72 linhas de recibo e sem divergências de hash na conferência registrada. Isso não comprova inventário exaustivo de todos os WebPs da origem Telegram.

A estrutura de pastas por finalidade e a ligação técnica da cópia com o modelo ainda precisam ser executadas. Esta atualização registra a regra, não declara que pastas foram movidas, cópias públicas criadas ou schema alterado. Para a decisão completa e a sequência de implementação, consultar docs/IDENTIDADE-E-PROVENIENCIA-CATALOGO.md.
