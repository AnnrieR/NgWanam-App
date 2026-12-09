-- Qualify profile IDs so RETURNS TABLE's output variable "id" cannot conflict.
-- Direct replacements match the successful production Studio repair.
-- Preserve all feedback, review decisions, aggregate calculations and grants.
begin;

create or replace function public.get_admin_rider_feedback_queue()
returns table (
  id uuid,
  order_number bigint,
  rider_id uuid,
  rider_name text,
  customer_name text,
  rating integer,
  comment text,
  created_at timestamptz,
  review_status text
)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.profiles actor
    where actor.id = (select auth.uid())
      and actor.role = 'admin'
      and actor.is_active
  ) then
    raise exception 'Only active administrators can review rider feedback.';
  end if;

  return query
  select
    r.id, o.order_number, r.rider_id,
    rider.full_name, customer.full_name,
    r.rating, r.comment, r.created_at,
    r.rider_review_status
  from public.delivery_ratings r
  join public.deliveries d on d.id = r.delivery_id
  join public.orders o on o.id = d.order_id
  join public.profiles rider on rider.id = r.rider_id
  join public.profiles customer on customer.id = r.customer_id
  order by r.created_at desc, r.id;
end $$;

create or replace function public.get_my_approved_rider_feedback()
returns table (
  id uuid,
  rating integer,
  comment text,
  customer_initials text,
  created_at timestamptz
)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.profiles actor
    where actor.id = (select auth.uid())
      and actor.role = 'delivery'
      and actor.is_active
  ) then
    raise exception 'Only active riders can read their approved feedback.';
  end if;

  return query
  select
    r.id,
    r.rating,
    r.comment,
    coalesce(
      (
        select string_agg(
          upper(left(part, 1)) || '.',
          '' order by ordinal
        )
        from unnest(
          regexp_split_to_array(
            btrim(regexp_replace(
              coalesce(p.full_name, ''),
              '[^[:alpha:] ]', '', 'g'
            )),
            '\s+'
          )
        ) with ordinality as names(part, ordinal)
        where part <> '' and ordinal <= 3
      ),
      'Customer'
    ),
    r.created_at
  from public.delivery_ratings r
  join public.profiles p on p.id = r.customer_id
  where r.rider_id = (select auth.uid())
    and r.rider_review_status = 'approved'
  order by r.created_at desc, r.id;
end $$;

notify pgrst, 'reload schema';

commit;
