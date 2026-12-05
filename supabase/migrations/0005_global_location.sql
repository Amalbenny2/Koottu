-- Global location: "district" has always been plain text, so no table change
-- is needed. This only makes Discover's city/area matching case-insensitive,
-- now that the app accepts any city or area in the world as free text.
create or replace function discover(p_pet uuid, p_filters jsonb default '{}') returns jsonb language plpgsql stable security definer set search_path=public as $$
declare me pets; begin
  perform k_own(p_pet); select * into me from pets where id=p_pet;
  return coalesce((select jsonb_agg(k_pet(id)) from (
    select x.id from pets x where x.parent_id<>me.parent_id and k_visible_pet(x.id)
      and (p_filters->>'species' is null or x.species=p_filters->>'species')
      and (p_filters->>'district' is null or lower(x.district)=lower(p_filters->>'district'))
      and (p_filters->>'size' is null or x.size=p_filters->>'size')
      and (p_filters->>'sex' is null or x.sex=p_filters->>'sex')
      and (p_filters->>'energy' is null or x.energy=p_filters->>'energy')
      and (p_filters->>'purpose' is null or (p_filters->>'purpose')=any(x.purposes))
      and (p_filters->>'q' is null or x.name ilike '%'||(p_filters->>'q')||'%' or x.breed ilike '%'||(p_filters->>'q')||'%' or x.username ilike '%'||(p_filters->>'q')||'%')
      and not exists(select 1 from passes where from_pet=p_pet and to_pet=x.id and created_at > now()-interval '30 days')
      and not exists(select 1 from interests where from_pet=p_pet and to_pet=x.id)
      and not exists(select 1 from matches where pet_a=least(p_pet,x.id) and pet_b=greatest(p_pet,x.id))
    order by (lower(x.district)=lower(me.district)) desc, (x.species=me.species) desc, (x.energy=me.energy) desc, x.created_at desc
    limit 20) s),'[]');
end $$;

-- ---------- permissions: nothing is callable unless listed here ----------
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig, p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.proname !~ '^k_' and f.proname <> 'can_read_media' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
grant execute on function public.can_read_media(text) to authenticated;
