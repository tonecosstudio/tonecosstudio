
create or replace function public.tonart_collector_curate_occurrence(
  p_id uuid,
  p_file_name text default null,
  p_studio text default null,
  p_franchise text default null,
  p_character_name text default null,
  p_classification_status text default null,
  p_curated_folder text default null,
  p_duplicate_state text default null,
  p_duplicate_of uuid default null,
  p_note text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_before jsonb;
  v_after jsonb;
  v_status text;
  v_duplicate_state text;
  v_file_name text;
begin
  if not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  v_status := coalesce(p_classification_status, 'unclassified');
  v_duplicate_state := coalesce(p_duplicate_state, 'none');
  v_file_name := nullif(btrim(coalesce(p_file_name, '')), '');

  if v_status not in ('unclassified','classified','review','discarded') then
    raise exception 'Invalid classification status' using errcode = '22023';
  end if;
  if v_duplicate_state not in ('none','same_asset','candidate','confirmed','dismissed') then
    raise exception 'Invalid duplicate state' using errcode = '22023';
  end if;
  if p_file_name is not null and (v_file_name is null or length(v_file_name) > 240) then
    raise exception 'Invalid file name' using errcode = '22023';
  end if;
  if length(coalesce(p_studio,'')) > 120
     or length(coalesce(p_franchise,'')) > 160
     or length(coalesce(p_character_name,'')) > 160
     or length(coalesce(p_curated_folder,'')) > 500
     or length(coalesce(p_note,'')) > 1200 then
    raise exception 'Curation field exceeds limit' using errcode = '22023';
  end if;
  if p_duplicate_of = p_id then
    raise exception 'Occurrence cannot be a duplicate of itself' using errcode = '22023';
  end if;
  if v_duplicate_state = 'confirmed' and p_duplicate_of is null then
    raise exception 'A confirmed duplicate must reference its canonical occurrence' using errcode = '22023';
  end if;
  if p_duplicate_of is not null and not exists (
    select 1 from public.tonart_collector_occurrences where id = p_duplicate_of
  ) then
    raise exception 'Canonical duplicate occurrence not found' using errcode = 'P0002';
  end if;

  select jsonb_build_object(
    'fileName', file_name,
    'studio', studio,
    'franchise', franchise,
    'characterName', character_name,
    'classificationStatus', classification_status,
    'curatedFolder', curated_folder,
    'duplicateState', duplicate_state,
    'duplicateOf', duplicate_of
  ) into v_before
  from public.tonart_collector_occurrences
  where id = p_id
  for update;

  if v_before is null then
    raise exception 'Collector occurrence not found' using errcode = 'P0002';
  end if;

  update public.tonart_collector_occurrences
  set file_name = coalesce(v_file_name, file_name),
      studio = nullif(btrim(coalesce(p_studio, studio)), ''),
      franchise = nullif(btrim(coalesce(p_franchise, franchise)), ''),
      character_name = nullif(btrim(coalesce(p_character_name, character_name)), ''),
      classification_status = v_status,
      curated_folder = nullif(btrim(coalesce(p_curated_folder, curated_folder)), ''),
      duplicate_state = v_duplicate_state,
      duplicate_of = p_duplicate_of,
      updated_at = now()
  where id = p_id
  returning jsonb_build_object(
    'fileName', file_name,
    'studio', studio,
    'franchise', franchise,
    'characterName', character_name,
    'classificationStatus', classification_status,
    'curatedFolder', curated_folder,
    'duplicateState', duplicate_state,
    'duplicateOf', duplicate_of
  ) into v_after;

  insert into public.tonart_collector_audit_events(
    actor_user_id, entity_type, entity_id, action, before_state, after_state, details
  ) values (
    (select auth.uid()),
    'occurrence',
    p_id::text,
    case
      when v_before->>'fileName' is distinct from v_after->>'fileName' then 'rename_and_curate'
      when v_before->>'duplicateState' is distinct from v_after->>'duplicateState' then 'review_duplicate'
      else 'curate'
    end,
    v_before,
    v_after,
    jsonb_build_object('note', nullif(btrim(coalesce(p_note,'')), ''))
  );

  return jsonb_build_object('id', p_id, 'before', v_before, 'after', v_after);
end;
$$;

revoke all on function public.tonart_collector_curate_occurrence(uuid,text,text,text,text,text,text,text,uuid,text) from public, anon;
grant execute on function public.tonart_collector_curate_occurrence(uuid,text,text,text,text,text,text,text,uuid,text) to authenticated;
