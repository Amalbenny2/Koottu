-- Relevance Pass: Koottu's wedge is "find a safe walk / play buddy near you
-- this week" (see CRITIQUE.md). This migration adds the fields that decide
-- whether two pets actually get along, a daily walk log for the habit loop,
-- walk plans with a safety check-in, and a staff-only verified-parent badge.
-- Additive only: existing rows keep working with safe defaults.

-- ---------- pet compatibility + trust fields ----------
alter table pets add column temperament text not null default 'Unknown'
  check (temperament in ('Calm','Friendly','Shy','Reactive','Unknown'));
alter table pets add column good_with text[] not null default '{}'
  check (good_with <@ array['Dogs','Cats','Children','Small pets'] and cardinality(good_with) <= 4);
alter table pets add column walk_time text not null default 'Anytime'
  check (walk_time in ('Morning','Evening','Anytime'));
alter table pets add column vaccinated boolean not null default false;
alter table pets add column walk_buddy boolean not null default true;

-- Verified parent: set ONLY by staff (mod_verify_parent below). There is no
-- client function that sets this, so users cannot self-verify.
alter table parents add column verified_at timestamptz;

-- ---------- daily walk log (the retention loop) ----------
create table walk_logs(
  pet_id uuid not null references pets(id) on delete cascade,
  day date not null default current_date,
  minutes int not null default 30 check (minutes between 1 and 600),
  created_at timestamptz not null default now(),
  primary key(pet_id, day));
alter table walk_logs enable row level security;
revoke all on walk_logs from anon, authenticated;

-- ---------- plans: walk or playdate, with note + safety check-in ----------
alter table playdates add column kind text not null default 'playdate'
  check (kind in ('walk','playdate'));
alter table playdates add column note text not null default '' check (char_length(note) <= 200);
alter table playdates add column checkin_at timestamptz;
alter table playdates add column checked_in_by uuid references pets(id) on delete set null;

-- ---------- k_pet carries the new fields + trust badge ----------
create or replace function k_pet(p uuid) returns jsonb language sql stable security definer set search_path=public as $$
  select jsonb_build_object('id',x.id,'username',x.username,'name',x.name,'species',x.species,'breed',x.breed,
    'age', round((extract(epoch from age(x.birth_date))/31557600)::numeric,1),'birth_date',x.birth_date,'sex',x.sex,'size',x.size,'energy',x.energy,
    'traits',x.traits,'purposes',x.purposes,'bio',x.bio,'district',x.district,'photo',x.photo,'private',x.private,'mine',x.parent_id=auth.uid(),'companion',x.is_companion,
    'temperament',x.temperament,'good_with',x.good_with,'walk_time',x.walk_time,'vaccinated',x.vaccinated,'walk_buddy',x.walk_buddy,
    'parent_verified', exists(select 1 from parents o where o.id=x.parent_id and o.verified_at is not null))
  from pets x where x.id=p $$;

-- ---------- save_pet accepts the new fields ----------
create or replace function save_pet(p_id uuid, p_data jsonb) returns uuid language plpgsql security definer set search_path=public as $$
declare me uuid := k_parent(); r uuid; ph text := p_data->>'photo'; begin
  if ph is not null and split_part(ph,'/',1) <> me::text then raise exception 'Invalid photo'; end if;
  if p_id is null then
    if (select count(*) from pets where parent_id=me) >= 8 then raise exception 'You can add up to 8 pets'; end if;
    insert into pets(parent_id,username,name,species,breed,birth_date,sex,size,energy,traits,purposes,bio,district,photo,private,
        temperament,good_with,walk_time,vaccinated,walk_buddy)
    values(me, lower(p_data->>'username'), trim(p_data->>'name'), p_data->>'species', coalesce(nullif(trim(p_data->>'breed'),''),'Mixed breed'),
      (p_data->>'birth_date')::date, p_data->>'sex', p_data->>'size', p_data->>'energy',
      array(select jsonb_array_elements_text(coalesce(p_data->'traits','[]'))), array(select jsonb_array_elements_text(p_data->'purposes')),
      coalesce(p_data->>'bio',''), p_data->>'district', ph, coalesce((p_data->>'private')::boolean,false),
      coalesce(nullif(p_data->>'temperament',''),'Unknown'),
      array(select jsonb_array_elements_text(coalesce(p_data->'good_with','[]'))),
      coalesce(nullif(p_data->>'walk_time',''),'Anytime'),
      coalesce((p_data->>'vaccinated')::boolean,false),
      coalesce((p_data->>'walk_buddy')::boolean,true)) returning id into r;
  else
    perform k_own(p_id);
    update pets set username=lower(p_data->>'username'), name=trim(p_data->>'name'), species=p_data->>'species', breed=coalesce(nullif(trim(p_data->>'breed'),''),'Mixed breed'),
      birth_date=(p_data->>'birth_date')::date, sex=p_data->>'sex', size=p_data->>'size', energy=p_data->>'energy',
      traits=array(select jsonb_array_elements_text(coalesce(p_data->'traits','[]'))), purposes=array(select jsonb_array_elements_text(p_data->'purposes')),
      bio=coalesce(p_data->>'bio',''), district=p_data->>'district', photo=coalesce(ph,photo), private=coalesce((p_data->>'private')::boolean,false),
      temperament=coalesce(nullif(p_data->>'temperament',''),temperament),
      good_with=case when p_data ? 'good_with' then array(select jsonb_array_elements_text(coalesce(p_data->'good_with','[]'))) else good_with end,
      walk_time=coalesce(nullif(p_data->>'walk_time',''),walk_time),
      vaccinated=coalesce((p_data->>'vaccinated')::boolean,vaccinated),
      walk_buddy=coalesce((p_data->>'walk_buddy')::boolean,walk_buddy)
    where id=p_id returning id into r;
  end if;
  return r;
exception when unique_violation then raise exception 'That username is taken';
end $$;

-- ---------- discover: honest compatibility ranking, companions still out ----------
create or replace function discover(p_pet uuid, p_filters jsonb default '{}') returns jsonb language plpgsql stable security definer set search_path=public as $$
declare me pets; begin
  perform k_own(p_pet); select * into me from pets where id=p_pet;
  return coalesce((select jsonb_agg(k_pet(id)) from (
    select x.id,
      (case when lower(x.district)=lower(me.district) then 4 else 0 end
       + case when x.energy=me.energy then 3 else 0 end
       + case when x.size=me.size then 2 else 0 end
       + case when x.walk_time=me.walk_time or x.walk_time='Anytime' or me.walk_time='Anytime' then 2 else 0 end
       + case when x.temperament<>'Unknown' and me.temperament<>'Unknown'
              and not (x.temperament='Reactive' and me.temperament='Reactive') then 2 else 0 end
       + case when x.species=me.species then 1 else 0 end
       + case when x.vaccinated then 1 else 0 end
       + case when exists(select 1 from parents o where o.id=x.parent_id and o.verified_at is not null) then 1 else 0 end
       + case when x.purposes && me.purposes then 1 else 0 end) as score
    from pets x where x.parent_id<>me.parent_id and k_visible_pet(x.id) and not x.is_companion
      and (p_filters->>'species' is null or x.species=p_filters->>'species')
      and (p_filters->>'district' is null or lower(x.district)=lower(p_filters->>'district'))
      and (p_filters->>'size' is null or x.size=p_filters->>'size')
      and (p_filters->>'sex' is null or x.sex=p_filters->>'sex')
      and (p_filters->>'energy' is null or x.energy=p_filters->>'energy')
      and (p_filters->>'purpose' is null or (p_filters->>'purpose')=any(x.purposes))
      and (p_filters->>'walk_time' is null or x.walk_time=p_filters->>'walk_time' or x.walk_time='Anytime')
      and (p_filters->>'vaccinated' is null or x.vaccinated)
      and (p_filters->>'q' is null or x.name ilike '%'||(p_filters->>'q')||'%' or x.breed ilike '%'||(p_filters->>'q')||'%' or x.username ilike '%'||(p_filters->>'q')||'%')
      and not exists(select 1 from passes where from_pet=p_pet and to_pet=x.id and created_at > now()-interval '30 days')
      and not exists(select 1 from interests where from_pet=p_pet and to_pet=x.id)
      and not exists(select 1 from matches where pet_a=least(p_pet,x.id) and pet_b=greatest(p_pet,x.id))
    order by score desc, x.created_at desc
    limit 20) s),'[]');
end $$;

-- ---------- walk log + today status ----------
create function log_walk(p_pet uuid, p_minutes int default 30) returns jsonb language plpgsql security definer set search_path=public as $$
begin
  perform k_own(p_pet);
  if p_minutes is null or p_minutes < 1 or p_minutes > 600 then raise exception 'Walk minutes must be between 1 and 600'; end if;
  insert into walk_logs(pet_id,day,minutes) values(p_pet,current_date,p_minutes)
    on conflict(pet_id,day) do update set minutes=excluded.minutes;
  return today_status(p_pet);
end $$;

create function today_status(p_pet uuid) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare streak int := 0; d date; begin
  perform k_own(p_pet);
  -- streak: consecutive logged days ending today, or yesterday if today is not logged yet
  d := case when exists(select 1 from walk_logs where pet_id=p_pet and day=current_date)
            then current_date else current_date - 1 end;
  while exists(select 1 from walk_logs where pet_id=p_pet and day=d) loop
    streak := streak + 1; d := d - 1;
  end loop;
  return jsonb_build_object(
    'today_done', exists(select 1 from walk_logs where pet_id=p_pet and day=current_date),
    'today_minutes', coalesce((select minutes from walk_logs where pet_id=p_pet and day=current_date),0),
    'streak', streak,
    'week_walks', (select count(*) from walk_logs where pet_id=p_pet and day > current_date - 7),
    'next_plan', (select jsonb_build_object('id',p.id,'kind',p.kind,'place',p.place,'starts_at',p.starts_at,'status',p.status)
                  from playdates p join matches m on m.id=p.match_id
                  where p_pet in (m.pet_a,m.pet_b) and m.status='active'
                    and p.status in ('proposed','confirmed') and p.starts_at > now()
                  order by p.starts_at limit 1));
end $$;

-- ---------- plans with kind/note, safety check-in ----------
create function propose_plan(p_match uuid, p_place text, p_at timestamptz, p_kind text default 'playdate', p_note text default '')
returns void language plpgsql security definer set search_path=public as $$
declare mine uuid := k_my_side(p_match); begin
  if p_at <= now() then raise exception 'Choose a time in the future'; end if;
  if coalesce(p_kind,'playdate') not in ('walk','playdate') then raise exception 'Plan kind must be walk or playdate'; end if;
  perform k_limit('playdate', 10, interval '1 day');
  insert into playdates(match_id,proposed_by,place,starts_at,kind,note)
    values(p_match,mine,trim(p_place),p_at,coalesce(p_kind,'playdate'),coalesce(trim(p_note),''));
  perform k_notify((select case when pet_a=mine then pet_b else pet_a end from matches where id=p_match),'playdate',mine,p_match);
end $$;

-- old entry point keeps working, now as a playdate plan
create or replace function propose_playdate(p_match uuid, p_place text, p_at timestamptz) returns void language plpgsql security definer set search_path=public as $$
begin perform propose_plan(p_match,p_place,p_at,'playdate',''); end $$;

create function checkin_plan(p_id uuid) returns void language plpgsql security definer set search_path=public as $$
declare d playdates; mine uuid; begin
  select * into d from playdates where id=p_id; if d.id is null then raise exception 'Plan not found'; end if;
  mine := k_my_side(d.match_id);
  if d.status <> 'confirmed' then raise exception 'Only a confirmed plan can be checked in'; end if;
  update playdates set checkin_at=now(), checked_in_by=mine where id=p_id;
end $$;

-- chat now returns the full plan ticket
create or replace function chat(p_match uuid) returns jsonb language plpgsql security definer set search_path=public as $$
declare mine uuid := k_my_side(p_match); begin
  update messages set read_at=now() where match_id=p_match and sender_pet<>mine and read_at is null;
  return jsonb_build_object('my_pet',mine,
    'other',(select k_pet(case when pet_a=mine then pet_b else pet_a end) from matches where id=p_match),
    'messages',coalesce((select jsonb_agg(jsonb_build_object('id',id,'mine',sender_pet=mine,'body',body,'at',created_at) order by id) from (select * from messages where match_id=p_match order by id desc limit 100) s),'[]'),
    'playdates',coalesce((select jsonb_agg(jsonb_build_object('id',id,'place',place,'starts_at',starts_at,'status',status,'mine',proposed_by=mine,
        'kind',kind,'note',note,'checkin_at',checkin_at) order by starts_at)
      from playdates where match_id=p_match and status<>'cancelled' and starts_at > now()-interval '1 day'),'[]'));
end $$;

-- ---------- staff-only verified parent ----------
create function mod_verify_parent(p_pet uuid) returns void language plpgsql security definer set search_path=public as $$
declare o uuid; begin
  perform k_staff();
  select parent_id into o from pets where id=p_pet;
  if o is null then raise exception 'Pet not found'; end if;
  update parents set verified_at=now() where id=o;
end $$;

create function mod_verify_username(p_username text) returns void language plpgsql security definer set search_path=public as $$
declare t uuid; begin
  perform k_staff();
  select id into t from pets where username=lower(trim(p_username));
  if t is null then raise exception 'Pet not found'; end if;
  perform mod_verify_parent(t);
end $$;

-- ---------- permissions: nothing is callable unless listed here ----------
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig, p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.proname !~ '^k_' and f.proname <> 'can_read_media' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
grant execute on function public.can_read_media(text) to authenticated;
