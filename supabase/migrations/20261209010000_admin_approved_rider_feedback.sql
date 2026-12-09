-- Final decision: private customer -> admin -> assigned rider. No public feedback.
-- Standalone on the original delivery-ratings schema; the November public-
-- testimonial migration is NOT a prerequisite. Preserve all old rating/comment data.
begin;
alter table public.delivery_ratings
  add column if not exists rider_review_status text not null default 'pending'
    check (rider_review_status in ('pending','approved','private')),
  add column if not exists rider_reviewed_by uuid references public.profiles(id),
  add column if not exists rider_reviewed_at timestamptz;

-- New review metadata is separate: a previous public approval does not implicitly
-- approve sharing a comment with a rider. Existing submissions start pending.
drop policy if exists "authorized users read delivery ratings" on public.delivery_ratings;
drop policy if exists "authors and admins read private delivery ratings" on public.delivery_ratings;
create policy "authors and admins read private delivery ratings" on public.delivery_ratings
for select to authenticated using (exists(select 1 from public.profiles p
  where p.id=(select auth.uid()) and p.is_active and (p.id=customer_id or p.role='admin')));
revoke all on public.delivery_ratings from public,anon;
revoke insert,update,delete on public.delivery_ratings from authenticated;

-- Disable the old public endpoint, even if an old client calls it directly.
do $$ begin
  if to_regprocedure('public.get_public_rider_testimonials()') is not null then
    revoke all on function public.get_public_rider_testimonials() from public,anon,authenticated;
  end if;
end $$;

create or replace function public.get_admin_rider_feedback_queue()
returns table(id uuid,order_number bigint,rider_id uuid,rider_name text,customer_name text,
  rating integer,comment text,created_at timestamptz,review_status text)
language plpgsql stable security definer set search_path='' as $$
begin
  if not exists(select 1 from public.profiles actor where actor.id=(select auth.uid()) and actor.role='admin' and actor.is_active) then
    raise exception 'Only active administrators can review rider feedback.';
  end if;
  return query select r.id,o.order_number,r.rider_id,rider.full_name,customer.full_name,
    r.rating,r.comment,r.created_at,r.rider_review_status
    from public.delivery_ratings r join public.deliveries d on d.id=r.delivery_id
    join public.orders o on o.id=d.order_id
    join public.profiles rider on rider.id=r.rider_id join public.profiles customer on customer.id=r.customer_id
    order by r.created_at desc,r.id;
end $$;

create or replace function public.review_rider_feedback(p_rating_id uuid,p_decision text)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not exists(select 1 from public.profiles actor where actor.id=(select auth.uid()) and actor.role='admin' and actor.is_active) then
    raise exception 'Only active administrators can review rider feedback.';
  end if;
  if p_decision is null or p_decision not in ('approved','private','pending') then raise exception 'Invalid review decision.'; end if;
  -- Approval is allowed for ALL 1-5-star ratings, including negative comments.
  -- No rewriting of the original comment, star value or aggregate computation.
  update public.delivery_ratings set rider_review_status=p_decision,
    rider_reviewed_by=(select auth.uid()),rider_reviewed_at=now() where id=p_rating_id;
  if not found then raise exception 'Feedback not found.'; end if;
end $$;

create or replace function public.get_my_approved_rider_feedback()
returns table(id uuid,rating integer,comment text,customer_initials text,created_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
  if not exists(select 1 from public.profiles actor where actor.id=(select auth.uid()) and actor.role='delivery' and actor.is_active) then
    raise exception 'Only active riders can read their approved feedback.';
  end if;
  return query select r.id,r.rating,r.comment,
    coalesce((select string_agg(upper(left(part,1))||'.','' order by ordinal)
      from unnest(regexp_split_to_array(btrim(regexp_replace(coalesce(p.full_name,''),'[^[:alpha:] ]','','g')),'\s+'))
        with ordinality as names(part,ordinal) where part<>'' and ordinal<=3),'Customer'),
    r.created_at
    from public.delivery_ratings r join public.profiles p on p.id=r.customer_id
    where r.rider_id=(select auth.uid()) and r.rider_review_status='approved'
    order by r.created_at desc,r.id;
end $$;

revoke all on function public.get_admin_rider_feedback_queue() from public,anon;
revoke all on function public.review_rider_feedback(uuid,text) from public,anon;
revoke all on function public.get_my_approved_rider_feedback() from public,anon;
grant execute on function public.get_admin_rider_feedback_queue() to authenticated;
grant execute on function public.review_rider_feedback(uuid,text) to authenticated;
grant execute on function public.get_my_approved_rider_feedback() to authenticated;
-- Existing submit_delivery_rating and get_rider_rating_summaries stay unchanged.
notify pgrst, 'reload schema';
commit;
