CREATE INDEX IF NOT EXISTS idx_tonart_collector_audit_events_created_at
  ON public.tonart_collector_audit_events (created_at DESC);

CREATE OR REPLACE FUNCTION public.tonart_collector_agent_dashboard()
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
  WITH asset_stats AS (
    SELECT
      count(*) AS assets,
      count(*) FILTER (WHERE storage_status = 'stored') AS stored_assets,
      coalesce(sum(original_size) FILTER (WHERE storage_status = 'stored'), 0) AS stored_bytes,
      count(*) FILTER (WHERE storage_status IN ('queued', 'uploading')) AS pending_uploads,
      coalesce(sum(original_size) FILTER (WHERE storage_status IN ('queued', 'uploading')), 0) AS pending_bytes,
      count(*) FILTER (WHERE storage_status = 'failed') AS failed_uploads
    FROM public.tonart_collector_assets
  ),
  occurrence_stats AS (
    SELECT
      count(*) AS occurrences,
      count(*) FILTER (WHERE classification_status = 'unclassified') AS unclassified,
      count(*) FILTER (WHERE duplicate_state IN ('same_asset', 'candidate', 'confirmed')) AS duplicate_occurrences
    FROM public.tonart_collector_occurrences
  )
  SELECT jsonb_build_object(
    'sources', (SELECT count(*) FROM public.tonart_collector_sources),
    'posts', (SELECT count(*) FROM public.tonart_collector_posts),
    'occurrences', occurrence_stats.occurrences,
    'assets', asset_stats.assets,
    'stored_assets', asset_stats.stored_assets,
    'stored_bytes', asset_stats.stored_bytes,
    'pending_uploads', asset_stats.pending_uploads,
    'pending_bytes', asset_stats.pending_bytes,
    'failed_uploads', asset_stats.failed_uploads,
    'unclassified', occurrence_stats.unclassified,
    'duplicate_occurrences', occurrence_stats.duplicate_occurrences,
    'last_activity_at', (SELECT max(created_at) FROM public.tonart_collector_audit_events)
  )
  FROM asset_stats CROSS JOIN occurrence_stats;
$function$;
