-- Stories: photos that disappear 24 hours after posting.
-- Same access model as posts: tables are closed to clients, everything goes
-- through the functions below, and a story is visible when its pet is visible
-- and the pet is public or the viewer's pet follows it (accepted).

create table stories(
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references pets(id) on delete cascade,
  image text not null,
  caption text not null default '' check (char_length(caption) <= 200),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours');
create index on stories(pet_id, created_at desc);
create index on stories(expires_at);

create table story_views(
  story_id uuid not null references stories(id) on delete cascade,
  viewer_pet uuid not null references pets(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key(story_id, viewer_pet));
create index on story_views(viewer_pet);

alter table stories enable row level security;
alter table story_views enable row level security;
revoke all on stories from anon, authenticated;
revoke all on story_views from anon, authenticated;

-- ---------- helpers ----------
create function k_visible_story(s uuid) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from stories t join pets x on x.id=t.pet_id where t.id=s and t.expires_at > now()
    and k_visible_pet(x.id)
    and (x.parent_id=auth.uid() or not x.private or k_follows_me(x.id))) $$;

-- ---------- stories ----------
create function create_story(p_pet uuid, p_image text, p_caption text default '') returns uuid language plpgsql security definer set search_path=public as $$
declare r uuid; begin
  perform k_own(p_pet);
  if split_part(p_image,'/',1) <> auth.uid()::text then raise exception 'Invalid photo'; end if;
  perform k_limit('story', 20, interval '1 day');
  insert into stories(pet_id,image,caption) values(p_pet,p_image,coalesce(trim(p_caption),'')) returning id into r; return r; end $$;

-- One group per pet: my own pets first, then pets I follow. Unseen groups first.
create function stories_feed(p_pet uuid) returns jsonb language plpgsql stable security definer set search_path=public as $$
begin perform k_own(p_pet); return coalesce((select jsonb_agg(row_to_json(g) order by g.mine desc, g.seen, g.latest desc) from (
  select x.parent_id=auth.uid() as mine, k_pet(x.id) pet,
    coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'image',t.image,'caption',t.caption,'created_at',t.created_at,'expires_at',t.expires_at,
        'mine',x.parent_id=auth.uid(),'seen',exists(select 1 from story_views v where v.story_id=t.id and v.viewer_pet=p_pet))
      order by t.created_at) from stories t where t.pet_id=x.id and t.expires_at > now()),'[]') stories,
    not exists(select 1 from stories t where t.pet_id=x.id and t.expires_at > now()
      and not exists(select 1 from story_views v where v.story_id=t.id and v.viewer_pet=p_pet)) seen,
    (select max(t.created_at) from stories t where t.pet_id=x.id and t.expires_at > now()) latest
  from pets x
  where exists(select 1 from stories t where t.pet_id=x.id and t.expires_at > now())
    and (x.parent_id=auth.uid()
      or exists(select 1 from follows f where f.follower=p_pet and f.followed=x.id and f.status='accepted'))
    and k_visible_pet(x.id)
    and (x.parent_id=auth.uid() or not x.private or k_follows_me(x.id))) g),'[]');
end $$;

create function mark_story_viewed(p_pet uuid, p_story uuid) returns void language plpgsql security definer set search_path=public as $$
begin perform k_own(p_pet);
  if not k_visible_story(p_story) then raise exception 'Story not available'; end if;
  insert into story_views(story_id,viewer_pet) values(p_story,p_pet) on conflict do nothing; end $$;

create function story_viewers(p_story uuid) returns jsonb language plpgsql stable security definer set search_path=public as $$
begin
  if not exists(select 1 from stories t join pets x on x.id=t.pet_id where t.id=p_story and x.parent_id=k_parent()) then
    raise exception 'That is not your story'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('pet',k_pet(v.viewer_pet),'at',v.viewed_at) order by v.viewed_at desc)
    from story_views v where v.story_id=p_story and k_visible_pet(v.viewer_pet)),'[]'); end $$;

create function delete_story(p_story uuid) returns void language plpgsql security definer set search_path=public as $$
begin delete from stories t using pets x where t.id=p_story and x.id=t.pet_id and x.parent_id=k_parent();
  if not found then raise exception 'Not your story'; end if; end $$;

-- Story photos join the media a parent owns (used when an account is deleted).
create or replace function my_media() returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce(jsonb_agg(p),'[]') from (select photo p from pets where parent_id=k_uid() and photo is not null
    union select s.image from posts s join pets x on x.id=s.pet_id where x.parent_id=k_uid()
    union select t.image from stories t join pets x on x.id=t.pet_id where x.parent_id=k_uid()) q $$;

-- Story photos get the same private-storage protection as post photos.
create or replace function public.can_read_media(p_name text) returns boolean language sql stable security definer set search_path=public as $$
  select auth.uid() is not null and (
    split_part(p_name,'/',1)=auth.uid()::text
    or exists(select 1 from pets where photo=p_name and k_visible_pet(id))
    or exists(select 1 from posts where image=p_name and k_visible_post(id))
    or exists(select 1 from stories where image=p_name and k_visible_story(id))) $$;

-- ---------- permissions: nothing is callable unless listed here ----------
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig, p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.proname !~ '^k_' and f.proname <> 'can_read_media' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
-- can_read_media keeps the grant it was given in 0003 (it is used by storage policies, not called by the app).
grant execute on function public.can_read_media(text) to authenticated;
