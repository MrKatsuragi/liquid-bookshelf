-- Profile library search matches the way the app's own search does: case and accents fall
-- away, Turkish I/İ/ı/i all match i, German ß matches ss, and letters of any script stay.
-- Punctuation (including % and _) becomes a space, so the folded term needs no LIKE escaping.
-- Only the search filter changes; access checks, paging and sorting are as before.
begin;
create or replace function social_private.fold_search_text(value text) returns text
language sql immutable parallel safe set search_path='' as $$
 select btrim(regexp_replace(
  replace(replace(replace(replace(lower(translate(coalesce(value,''),
   'İIıÇçĞğÖöŞşÜüÂâÎîÛûÄäËëÏïÉéÈèÊêÁáÀàÓóÒòÚúÙùÑñÅåØøÆæŒœЁё',
   'iiiccggoossuuaaiiuuaaeeiieeeeeeaaaaoooouuuunnaaooææœœее')),
   'ß','ss'),'æ','ae'),'œ','oe'),'đ','d'),
  '[^[:alnum:]]+',' ','g'))
$$;
revoke all on function social_private.fold_search_text(text) from public, anon, authenticated;

create or replace function public.reader_profile_books(handle text, read_filter text default 'all', search text default '', sort_by text default 'recent', page_offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare viewer uuid := auth.uid(); owner uuid; term text;
begin
 if read_filter not in ('all','read','unread') or sort_by not in ('recent','title','author') or page_offset < 0 or page_offset > 20000 or char_length(coalesce(search,'')) > 80 then
  raise exception 'Invalid request' using errcode='22023';
 end if;
 select user_id into owner from public.profiles where lower(btrim(username)) = lower(btrim(handle)) limit 1;
 if owner is null or not social_private.profile_library_visible(owner, viewer) then raise exception 'Library unavailable' using errcode='42501'; end if;
 term := social_private.fold_search_text(search);
 return coalesce((select jsonb_agg(social_private.profile_book(x) order by n) from (
  select b, row_number() over (order by
    case when sort_by='title' then lower(b.title) end, case when sort_by='author' then lower(b.author) end,
    b.created_at desc, b.id desc) n
  from public.books b
  where b.user_id=owner and b.status::text<>'suggested'
   and (read_filter='all' or b.is_read = (read_filter='read'))
   and (term = '' or strpos(social_private.fold_search_text(coalesce(b.title,'') || ' ' || coalesce(b.author,'')), term) > 0)
  order by n offset page_offset limit 48) page(x, n)),'[]'::jsonb);
end $$;
revoke all on function public.reader_profile_books(text,text,text,text,integer) from public;
grant execute on function public.reader_profile_books(text,text,text,text,integer) to anon, authenticated;
commit;
