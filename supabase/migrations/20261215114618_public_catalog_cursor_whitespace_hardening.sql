-- Public catalog cursor whitespace hardening.
-- public_catalog_encode_cursor emitted base64 with the PostgreSQL
-- 76-char line wrap and nothing stripped the whitespace, so long
-- anchors produced cursors the decoder rejected. The site gateway
-- normalizes cursors since f0ceb42f; this fixes the source.
-- Rollback: restore the definitions saved in the Passo 0 snapshot.

create or replace function public.public_catalog_encode_cursor(
  p_name text,
  p_id text
)
returns text
language sql
immutable
as $$
  select rtrim(
    translate(
      regexp_replace(
        encode(convert_to(json_build_object('name', p_name, 'id', p_id)::text, 'UTF8'), 'base64'),
        '\s', '', 'g'
      ),
      '+/',
      '-_'
    ),
    '='
  );
$$;

create or replace function public.public_catalog_decode_cursor(p_cursor text)
returns jsonb
language plpgsql
immutable
as $$
declare
  normalized text;
  decoded jsonb;
begin
  if p_cursor is null or p_cursor = '' then
    return null;
  end if;
  normalized := regexp_replace(p_cursor, '\s', '', 'g');
  normalized := translate(normalized, '-_', '+/');
  normalized := normalized || repeat('=', (4 - length(normalized) % 4) % 4);
  begin
    decoded := convert_from(decode(normalized, 'base64'), 'UTF8')::jsonb;
  exception when others then
    return null;
  end;
  if jsonb_typeof(decoded) <> 'object'
     or not (decoded ? 'name')
     or not (decoded ? 'id')
     or jsonb_typeof(decoded -> 'name') <> 'string'
     or jsonb_typeof(decoded -> 'id') <> 'string'
     or (decoded ->> 'id') = '' then
    return null;
  end if;
  return decoded;
end;
$$;

create or replace function public.public_catalog_decode_offset(p_cursor text)
returns integer
language plpgsql
immutable
as $$
declare
  normalized text;
  parsed integer;
begin
  if p_cursor is null or p_cursor = '' then
    return 0;
  end if;
  normalized := regexp_replace(p_cursor, '\s', '', 'g');
  normalized := normalized || repeat('=', (4 - length(normalized) % 4) % 4);
  begin
    parsed := convert_from(decode(normalized, 'base64'), 'UTF8')::integer;
  exception when others then
    return null;
  end;
  if parsed < 0 then
    return null;
  end if;
  return parsed;
end;
$$;
