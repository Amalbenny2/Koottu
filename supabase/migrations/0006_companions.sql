-- AI companions: friendly Koottu characters run by software, ALWAYS labelled.
-- They can post, be followed, welcome new members and chat in their own
-- companion chat. They can never be matched, never enter Discover, and
-- their chat always refuses meetings and contact sharing. Honesty is
-- enforced here in the database, not just in the UI.

alter table pets add column is_companion boolean not null default false;

create table companion_messages(
  id bigint generated always as identity primary key,
  pet_id uuid not null references pets(id) on delete cascade,
  companion_id uuid not null references pets(id) on delete cascade,
  from_companion boolean not null default false,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now());
create index on companion_messages(pet_id, companion_id, id);
alter table companion_messages enable row level security;
revoke all on companion_messages from anon, authenticated;

-- k_pet now carries the companion flag, so every screen can show the badge.
create or replace function k_pet(p uuid) returns jsonb language sql stable security definer set search_path=public as $$
  select jsonb_build_object('id',x.id,'username',x.username,'name',x.name,'species',x.species,'breed',x.breed,
    'age', round((extract(epoch from age(x.birth_date))/31557600)::numeric,1),'birth_date',x.birth_date,'sex',x.sex,'size',x.size,'energy',x.energy,
    'traits',x.traits,'purposes',x.purposes,'bio',x.bio,'district',x.district,'photo',x.photo,'private',x.private,'mine',x.parent_id=auth.uid(),'companion',x.is_companion)
  from pets x where x.id=p $$;

-- ---------- staff creates and runs companions ----------
create function create_companion(p_data jsonb) returns uuid language plpgsql security definer set search_path=public as $$
declare me uuid := k_staff(); r uuid; ph text := p_data->>'photo'; begin
  if ph is not null and split_part(ph,'/',1) <> me::text then raise exception 'Invalid photo'; end if;
  if (select count(*) from pets where is_companion) >= 12 then raise exception 'Companion limit reached'; end if;
  insert into pets(parent_id,username,name,species,breed,birth_date,sex,size,energy,traits,purposes,bio,district,photo,private,is_companion)
  values(me, lower(p_data->>'username'), trim(p_data->>'name'), p_data->>'species', coalesce(nullif(trim(p_data->>'breed'),''),'Mixed breed'),
    (p_data->>'birth_date')::date, p_data->>'sex', p_data->>'size', p_data->>'energy',
    array(select jsonb_array_elements_text(coalesce(p_data->'traits','[]'))), array['Friendship'],
    coalesce(p_data->>'bio',''), p_data->>'district', ph, false, true) returning id into r;
  return r;
exception when unique_violation then raise exception 'That username is taken';
end $$;

create function companions_list() returns jsonb language plpgsql stable security definer set search_path=public as $$
begin perform k_parent(); return coalesce((select jsonb_agg(k_pet(id) order by name) from pets where is_companion and k_visible_pet(id)),'[]'); end $$;

-- One post per companion per day, rotating through care tips. Staff-triggered
-- for now; a scheduled job can call the same function later.
create function companion_daily_post() returns int language plpgsql security definer set search_path=public as $$
declare c pets; n int := 0; caps text[] := array[
  'Morning zoomies are normal. A short game before breakfast helps the whole day go calmer.',
  'Fresh water, every day, in a washed bowl. Small habit, big health.',
  'New friend tip: let pets sniff and choose. Never force a greeting.',
  'Photo tip: natural light, eye level, treats ready. Your pet does the rest.',
  'Walks are sniffaris, not marches. Let them explore the smells.',
  'Grooming little and often beats a big battle once a month.',
  'Public parks, short first meetings, happy endings. That is a good playdate.'];
begin perform k_staff();
  for c in select * from pets where is_companion and photo is not null and not hidden loop
    if not exists(select 1 from posts where pet_id=c.id and created_at::date = current_date) then
      insert into posts(pet_id,image,caption,audience)
      values(c.id, c.photo, caps[1 + (extract(doy from current_date)::int + length(c.name)) % array_length(caps,1)], 'everyone');
      n := n + 1;
    end if;
  end loop; return n; end $$;

-- ---------- companions never match and never appear in Discover ----------
create or replace function express_interest(p_pet uuid, p_target uuid, p_note text default '') returns jsonb language plpgsql security definer set search_path=public as $$
declare m uuid; begin
  perform k_own(p_pet);
  if exists(select 1 from pets where id=p_target and is_companion) then raise exception 'AI companions cannot match. Say hello in their companion chat instead.'; end if;
  if exists(select 1 from pets where id=p_pet and is_companion) then raise exception 'AI companions cannot match.'; end if;
  if not k_visible_pet(p_target) or exists(select 1 from pets where id=p_target and parent_id=auth.uid()) then raise exception 'That pet is not available'; end if;
  perform pg_advisory_xact_lock(hashtext(least(p_pet,p_target)::text || greatest(p_pet,p_target)::text));
  if exists(select 1 from matches where pet_a=least(p_pet,p_target) and pet_b=greatest(p_pet,p_target)) then raise exception 'You have already matched before'; end if;
  if exists(select 1 from interests where from_pet=p_pet and to_pet=p_target) then raise exception 'Interest already sent'; end if;
  perform k_limit('interest', 30, interval '1 day');
  insert into interests(from_pet,to_pet,note) values(p_pet,p_target,coalesce(trim(p_note),''));
  if exists(select 1 from interests where from_pet=p_target and to_pet=p_pet and status in ('pending','declined')) then
    m := k_match(p_pet,p_target);
  else perform k_notify(p_target,'interest',p_pet); end if;
  return jsonb_build_object('match_id',m);
end $$;

create or replace function discover(p_pet uuid, p_filters jsonb default '{}') returns jsonb language plpgsql stable security definer set search_path=public as $$
declare me pets; begin
  perform k_own(p_pet); select * into me from pets where id=p_pet;
  return coalesce((select jsonb_agg(k_pet(id)) from (
    select x.id from pets x where x.parent_id<>me.parent_id and k_visible_pet(x.id) and not x.is_companion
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

-- ---------- companion chat: scripted, decent, bounded ----------
create function k_companion_reply(c pets, p_body text) returns text language plpgsql stable security definer set search_path=public as $$
declare b text := lower(p_body); n int;
begin
  if b ~ '(meet|meetup|address|phone|number|whatsapp|location|visit|come over)' then
    return 'I am an AI companion, so I cannot meet, visit or share contact details. But I can help you plan a safe first playdate in a public place with a real match.';
  elsif b ~ '(food|eat|diet|feed)' then
    return 'Good question. Regular meals, fresh water and slow changes between foods suit most pets. For anything specific to ' || c.name || 's friends, your vet knows your pet best.';
  elsif b ~ '(train|training|trick)' then
    return 'Short, happy sessions win: 5 minutes, one cue, treats and praise, then play. Consistency beats intensity, every time.';
  elsif b ~ '(vet|sick|ill|health|vaccine)' then
    return 'Health first: if a pet seems unwell, a vet visit is the kind answer. I can share general care tips, but I cannot diagnose.';
  elsif b ~ '(playdate|park|walk)' then
    return 'A great first playdate: a public park, both pets on leads, a short walk side by side, and let them choose whether to play. End while it is still fun.';
  elsif b ~ '(story|post|photo)' then
    return 'For a lovely post: natural light, get down to eye level, and capture the moment right after play. Stories disappear in 24 hours, so share the small moments too.';
  elsif b ~ '(hello|hi|hey|namaste)' then
    return 'Hello, friend of ' || c.name || '. I am one of Koottu''s AI companions - here every day for chats, tips and a warm welcome. How is your pet today?';
  elsif b ~ '(sad|lonely|bored)' then
    return 'A quiet day is okay. A new sniffy walk, a cardboard box to explore, or ten minutes of gentle play can change a pet''s whole afternoon.';
  else
    n := 1 + (length(p_body) % 3);
    return (array[
      'That sounds lovely. Tell me more about your pet - what do they enjoy most?',
      'Wonderful. Pets make ordinary days better, do they not? What did yours do today?',
      'I am glad you are here. If you like, ask me about playdates, photos, training or daily care.'])[n];
  end if;
end $$;

create function companion_chat(p_pet uuid, p_companion uuid) returns jsonb language plpgsql stable security definer set search_path=public as $$
begin perform k_own(p_pet);
  if not exists(select 1 from pets where id=p_companion and is_companion) or not k_visible_pet(p_companion) then raise exception 'Companion not available'; end if;
  return jsonb_build_object('companion', k_pet(p_companion),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('id',id,'mine',not from_companion,'body',body,'at',created_at) order by id)
      from (select * from companion_messages where pet_id=p_pet and companion_id=p_companion order by id desc limit 100) s),'[]')); end $$;

create function send_to_companion(p_pet uuid, p_companion uuid, p_body text) returns text language plpgsql security definer set search_path=public as $$
declare c pets; r text; begin
  perform k_own(p_pet);
  select * into c from pets where id=p_companion and is_companion;
  if c.id is null or not k_visible_pet(p_companion) then raise exception 'Companion not available'; end if;
  perform k_limit('companion_msg', 30, interval '1 minute');
  insert into companion_messages(pet_id,companion_id,from_companion,body) values(p_pet,p_companion,false,trim(p_body));
  r := k_companion_reply(c, p_body);
  insert into companion_messages(pet_id,companion_id,from_companion,body) values(p_pet,p_companion,true,r);
  return r; end $$;

-- ---------- a companion welcomes every new member ----------
create or replace function save_parent(p_name text, p_district text, p_bio text default '', p_adult boolean default false) returns void language plpgsql security definer set search_path=public as $$
declare u uuid := k_uid(); is_new boolean := not exists(select 1 from parents where id=u); comp uuid; begin
  if is_new and not coalesce(p_adult,false) then raise exception 'Koottu accounts are for adults aged 18 or older'; end if;
  insert into parents(id,name,district,bio) values(u,trim(p_name),p_district,coalesce(p_bio,''))
  on conflict(id) do update set name=excluded.name, district=excluded.district, bio=excluded.bio;
  if is_new then
    select id into comp from pets where is_companion and not hidden order by random() limit 1;
    if comp is not null then insert into notifications(parent_id,kind,actor_pet) values(u,'welcome',comp); end if;
  end if; end $$;

-- ---------- permissions: nothing is callable unless listed here ----------
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig, p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.proname !~ '^k_' and f.proname <> 'can_read_media' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
grant execute on function public.can_read_media(text) to authenticated;
