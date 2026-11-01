begin;
-- A completed Send remains recorded even if the shared recommendation is later
-- removed by an account cascade. A retry must never recreate it.
create table social_private.share_sends(
 sender_user_id uuid not null references auth.users(id) on delete cascade,
 request_key uuid not null,
 payload jsonb not null,
 share_id uuid references public.book_shares(id) on delete set null,
 created_at timestamptz not null default now(),
 primary key(sender_user_id,request_key)
);
revoke all on social_private.share_sends from public,anon,authenticated;
create function social_private.send_share_once(recipient_id uuid,book_ids uuid[],note text,request_key uuid)returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); prior social_private.share_sends; payload_value jsonb; sent uuid;
begin
 if actor is null then raise exception 'Sign in required' using errcode='42501';end if;
 if request_key is null then raise exception 'Invalid Send request' using errcode='22023';end if;
 payload_value:=jsonb_build_object('recipient',recipient_id,'books',book_ids,'note',coalesce(note,''));
 perform pg_advisory_xact_lock(hashtextextended('social-send:'||actor::text||':'||request_key::text,0));
 select * into prior from social_private.share_sends r where r.sender_user_id=actor and r.request_key=send_share_once.request_key;
 if found then
  if prior.payload<>payload_value then raise exception 'Send request changed' using errcode='22023';end if;
  if prior.share_id is null then raise exception 'Recommendation unavailable' using errcode='42501';end if;
  return prior.share_id;
 end if;
 sent:=social_private.send_share(recipient_id,book_ids,note);
 insert into social_private.share_sends(sender_user_id,request_key,payload,share_id)values(actor,request_key,payload_value,sent);
 return sent;
end $$;
revoke all on function social_private.send_share_once(uuid,uuid[],text,uuid) from public,anon,authenticated;
grant execute on function social_private.send_share_once(uuid,uuid[],text,uuid) to authenticated;
-- Require a request key at the public API boundary; the legacy implementation
-- can only be invoked by the checked private transaction above.
revoke all on function public.social_send_share(uuid,uuid[],text),social_private.send_share(uuid,uuid[],text) from authenticated;
create function public.social_send_share(recipient_id uuid,book_ids uuid[],note text,idempotency_key uuid)returns uuid
language sql security invoker set search_path='' as $$select social_private.send_share_once(recipient_id,book_ids,note,idempotency_key)$$;
revoke all on function public.social_send_share(uuid,uuid[],text,uuid) from public,anon,authenticated;
grant execute on function public.social_send_share(uuid,uuid[],text,uuid) to authenticated;
commit;
