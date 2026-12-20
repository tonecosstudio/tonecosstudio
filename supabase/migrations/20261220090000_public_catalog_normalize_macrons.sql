-- Corrige public_catalog_normalize: inclui os mácrons (ā ē ī ō ū) no mapa
-- de translate, alinhando a normalização da CONSULTA à regra que gerou a
-- coluna search_normalized (NFD + remoção das marcas combinantes U+0300–U+036F
-- + minúsculas — a normalizeText do script de carga do site, replicada em
-- catalogo-worker/src/normalize.js).
--
-- Causa: a função vigente (cutover 20261213090000) é lower() + mapa translate
-- fixo de 26 pares SEM os mácrons. A coluna, gerada por NFD, guarda 'ō' como
-- 'o'; já a consulta normalizada pela função mantém o mácron intacto — termo
-- com mácron não casa com nada e a busca devolve 0.
--
-- Prova (diff real Worker × Supabase novo, 19/12/2026 —
-- SITE-CATALOGO-CLOUDFLARE-DIFF-REAL-2026-12-19.md, §5):
--   busca 'ō' → Worker 21.700 × Supabase 0 · busca 'ū' → 17.933 × 0.
--   Teste vivo na função atual (20/12/2026):
--     public_catalog_normalize('Shōnen Yū Ō ū') = 'shōnen yū ō ū'.
--   Acervo: 12 fichas com mácron no nome (Sesshōmaru, Tōshirō Hitsugaya,
--   Kojirō Hyūga, Ōnoki, Gyūki, Raikō, Shihōin), hoje inalcançáveis pela
--   busca quando o termo é digitado com o mácron.
--
-- Escopo (diff mínimo e auditável): SÓ acrescenta āēīōū → aeiou ao fim dos
-- dois literais (26 → 31 pares, posições 1–26 intactas). As maiúsculas
-- (Ā Ē Ī Ō Ū) são cobertas porque lower() roda ANTES do translate — o mesmo
-- desenho do mapa atual, que só lista minúsculas.
--
-- Nenhum dado é reescrito: a coluna search_normalized já segue a regra NFD;
-- só muda a função do lado da consulta (chamada por public_catalog_page e
-- public_catalog_franchises). A função não é usada em índice, coluna gerada
-- ou view (pg_depend vazio, conferido em 20/12/2026); CREATE OR REPLACE
-- preserva os GRANTs existentes.
--
-- Prova local do mapa novo × regra da coluna, sobre os nomes reais e a
-- regressão dos termos já mapeados: onda-migration-ou/prova_normalize.py
-- (relatório ONDA-MIGRATION-OU-2026-12-20.md). A APLICAÇÃO desta migration
-- é ato posterior nomeado — este arquivo, sozinho, não altera banco nenhum.

create or replace function public.public_catalog_normalize(value text)
returns text
language sql
immutable
as $$
  select translate(
    lower(coalesce(value, '')),
    'áàâãäéèêëíìîïóòôõöúùûüýÿçñāēīōū',
    'aaaaaeeeeiiiiooooouuuuyycnaeiou'
  );
$$;
