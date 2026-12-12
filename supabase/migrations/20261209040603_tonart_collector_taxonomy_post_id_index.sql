CREATE INDEX IF NOT EXISTS idx_tonart_collector_occurrences_taxonomy_post
  ON public.tonart_collector_occurrences (studio, franchise, post_id)
  INCLUDE (classification_status);

ANALYZE public.tonart_collector_occurrences;

CREATE OR REPLACE FUNCTION public.tonart_collector_machine_gallery_taxonomy(
  p_classification_status text DEFAULT NULL,
  p_search text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  WITH base AS (
    SELECT
      coalesce(nullif(btrim(o.studio), ''), 'Sem Studio') AS studio,
      coalesce(nullif(btrim(o.franchise), ''), 'Sem franquia') AS franchise,
      o.post_id
    FROM public.tonart_collector_occurrences o
    WHERE (p_classification_status IS NULL OR o.classification_status = p_classification_status)
      AND (
        nullif(btrim(p_search), '') IS NULL
        OR o.search_vector @@ websearch_to_tsquery('simple', p_search)
      )
  ), franchise_groups AS (
    SELECT
      studio,
      franchise,
      count(DISTINCT post_id)::bigint AS models,
      count(*)::bigint AS records
    FROM base
    GROUP BY studio, franchise
  ), studio_groups AS (
    SELECT
      studio,
      sum(models)::bigint AS models,
      sum(records)::bigint AS records,
      count(*)::bigint AS franchise_count,
      jsonb_agg(
        jsonb_build_object('name', franchise, 'models', models, 'records', records)
        ORDER BY franchise
      ) AS franchises
    FROM franchise_groups
    GROUP BY studio
  )
  SELECT jsonb_build_object(
    'studios', coalesce(
      jsonb_agg(jsonb_build_object(
        'name', studio,
        'models', models,
        'records', records,
        'franchise_count', franchise_count,
        'franchises', franchises
      ) ORDER BY studio),
      '[]'::jsonb
    ),
    'total_models', coalesce(sum(models), 0),
    'total_records', coalesce(sum(records), 0)
  )
  FROM studio_groups;
$function$;
