# TONART — Missão de curadoria WebP (30/11/2026)

## Ordem
1. Fase A primeiro: examinar cada WebP sem nome ou não identificado pelas mensagens. A imagem é a evidência principal. Identificar personagem, franquia e estúdio; pesquisar fonte oficial quando necessário; classificar escultura completa, busto, diorama ou acessório; confirmar no SQLite; renomear apenas o WebP de curadoria.
2. Fase B somente após zerar A: revisar visualmente os WebP que receberam nomes iniciais do Telegram. Não reanalisar mensagens, legendas ou álbuns por rotina; já cumpriram a descoberta inicial.
3. Separar todo WebP por estúdio. Estúdio desconhecido fica temporariamente em _ESTUDIO_A_IDENTIFICAR.

## Rename permitido
Somente estado confirmado, com estúdio, título, variante e referência oficial completos. Estado provável/revisar ou nome vindo apenas da mensagem não autoriza rename. Preservar ID, SHA original Telegram, SHA físico WebP, nome/caminho anterior e novo. SHA físico precisa permanecer igual antes/depois do rename; hashes original e WebP convertido podem diferir e devem ser registrados separadamente. Originais Telegram nunca são movidos, renomeados, convertidos, sobrescritos ou excluídos. Não criar outro banco, serviço ou fila.

## Checkpoint do lote
479 WebP organizados; zero na raiz. Fase A inicial: 273 (2 concluídos; 271 restantes). Fase B inicial: 206 (9 concluídos; 197 restantes; bloqueada até zerar A). Total renomeado: 11 (9 Wicked, 2 StepanovSculpts). Restam 468 sem rename editorial concluído.
Recibos: AUDITORIA-MOVIMENTACAO-WEBP-2026-11-30.csv e AUDITORIA-RENOMEACAO-WEBP-2026-11-30.csv.
