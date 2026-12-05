-- ---------- internal helpers (not callable by clients) ----------
create function k_uid() returns uuid language plpgsql stable security definer set search_path=public as $$
declare u uuid := auth.uid(); begin
  if u is null then raise exception 'Please log in' using errcode='28000'; end if; return u; end $$;
create function k_parent() returns uuid language plpgsql stable security definer set search_path=public as $$
declare u uuid := k_uid(); s boolean; begin
  select suspended into s from parents where id=u;
  if s is null then raise exception 'Finish setting up your profile first'; end if;
  if s then raise exception 'This account is restricted'; end if; return u; end $$;
create function k_own(p uuid) returns uuid language plpgsql stable security definer set search_path=public as $$
begin if not exists(select 1 from pets where id=p and parent_id=k_parent()) then raise exception 'That is not your pet'; end if; return p; end $$;
create function k_blocked(a uuid, b uuid) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from blocks where (blocker=a and blocked=b) or (blocker=b and blocked=a)) $$;
create function k_visible_pet(p uuid) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from pets x join parents o on o.id=x.parent_id where x.id=p
    and (x.parent_id=auth.uid() or (not x.hidden and not o.suspended and not k_blocked(auth.uid(), x.parent_id)))) $$;
create function k_follows_me(p uuid) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from follows f join pets m on m.id=f.follower where f.followed=p and f.status='accepted' and m.parent_id=auth.uid()) $$;
create function k_visible_post(i uuid) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from posts s join pets x on x.id=s.pet_id where s.id=i and k_visible_pet(x.id)
    and (x.parent_id=auth.uid() or (not s.hidden and ((s.audience='everyone' and not x.private) or k_follows_me(x.id))))) $$;
create function k_limit(k text, max_n int, per interval) returns void language plpgsql security definer set search_path=public as $$
begin
  if (select count(*) from rate_events where user_id=auth.uid() and kind=k and at > now()-per) >= max_n then
    raise exception 'You are doing that too often. Please try again later.'; end if;
  insert into rate_events(user_id,kind) values(auth.uid(),k); end $$;
create function k_pet(p uuid) returns jsonb language sql stable security definer set search_path=public as $$
  select jsonb_build_object('id',x.id,'username',x.username,'name',x.name,'species',x.species,'breed',x.breed,
    'age', round((extract(epoch from age(x.birth_date))/31557600)::numeric,1),'birth_date',x.birth_date,'sex',x.sex,'size',x.size,'energy',x.energy,
    'traits',x.traits,'purposes',x.purposes,'bio',x.bio,'district',x.district,'photo',x.photo,'private',x.private,'mine',x.parent_id=auth.uid())
  from pets x where x.id=p $$;
create function k_notify(to_pet uuid, k text, actor uuid, m uuid default null) returns void language sql security definer set search_path=public as $$
  insert into notifications(parent_id,kind,actor_pet,match_id) select parent_id,k,actor,m from pets where id=to_pet and parent_id <> auth.uid() $$;
create function k_match(a uuid, b uuid) returns uuid language plpgsql security definer set search_path=public as $$
declare m uuid; begin
  insert into matches(pet_a,pet_b) values(least(a,b),greatest(a,b))
    on conflict(pet_a,pet_b) do update set status='active' returning id into m;
  update interests set status='accepted' where (from_pet=a and to_pet=b) or (from_pet=b and to_pet=a);
  perform k_notify(a,'match',b,m); perform k_notify(b,'match',a,m); return m; end $$;
-- returns my pet in an active match, or raises
create function k_my_side(m uuid) returns uuid language plpgsql stable security definer set search_path=public as $$
declare mine uuid; other uuid; me uuid := k_parent(); begin
  select case when a.parent_id=me then a.id else b.id end, case when a.parent_id=me then b.parent_id else a.parent_id end into mine, other
  from matches x join pets a on a.id=x.pet_a join pets b on b.id=x.pet_b
  where x.id=m and x.status='active' and me in (a.parent_id,b.parent_id);
  if mine is null or k_blocked(me,other) then raise exception 'This chat is closed'; end if; return mine; end $$;

-- ---------- account and pets ----------
create function save_parent(p_name text, p_district text, p_bio text default '', p_adult boolean default false) returns void language plpgsql security definer set search_path=public as $$
declare u uuid := k_uid(); begin
  if not exists(select 1 from parents where id=u) and not coalesce(p_adult,false) then raise exception 'Koottu accounts are for adults aged 18 or older'; end if;
  insert into parents(id,name,district,bio) values(u,trim(p_name),p_district,coalesce(p_bio,''))
  on conflict(id) do update set name=excluded.name, district=excluded.district, bio=excluded.bio; end $$;
create function me() returns jsonb language sql stable security definer set search_path=public as $$
  select jsonb_build_object(
    'parent',(select jsonb_build_object('name',name,'district',district,'bio',bio,'suspended',suspended) from parents where id=k_uid()),
    'pets',coalesce((select jsonb_agg(k_pet(id) order by created_at) from pets where parent_id=k_uid()),'[]'),
    'staff',exists(select 1 from staff where user_id=k_uid()),
    'unread',(select count(*) from notifications where parent_id=k_uid() and read_at is null)) $$;
create function save_pet(p_id uuid, p_data jsonb) returns uuid language plpgsql security definer set search_path=public as $$
declare me uuid := k_parent(); r uuid; ph text := p_data->>'photo'; begin
  if ph is not null and split_part(ph,'/',1) <> me::text then raise exception 'Invalid photo'; end if;
  if p_id is null then
    if (select count(*) from pets where parent_id=me) >= 8 then raise exception 'You can add up to 8 pets'; end if;
    insert into pets(parent_id,username,name,species,breed,birth_date,sex,size,energy,traits,purposes,bio,district,photo,private)
    values(me, lower(p_data->>'username'), trim(p_data->>'name'), p_data->>'species', coalesce(nullif(trim(p_data->>'breed'),''),'Mixed breed'),
      (p_data->>'birth_date')::date, p_data->>'sex', p_data->>'size', p_data->>'energy',
      array(select jsonb_array_elements_text(coalesce(p_data->'traits','[]'))), array(select jsonb_array_elements_text(p_data->'purposes')),
      coalesce(p_data->>'bio',''), p_data->>'district', ph, coalesce((p_data->>'private')::boolean,false)) returning id into r;
  else
    perform k_own(p_id);
    update pets set username=lower(p_data->>'username'), name=trim(p_data->>'name'), species=p_data->>'species', breed=coalesce(nullif(trim(p_data->>'breed'),''),'Mixed breed'),
      birth_date=(p_data->>'birth_date')::date, sex=p_data->>'sex', size=p_data->>'size', energy=p_data->>'energy',
      traits=array(select jsonb_array_elements_text(coalesce(p_data->'traits','[]'))), purposes=array(select jsonb_array_elements_text(p_data->'purposes')),
      bio=coalesce(p_data->>'bio',''), district=p_data->>'district', photo=coalesce(ph,photo), private=coalesce((p_data->>'private')::boolean,false)
    where id=p_id returning id into r;
  end if;
  return r;
exception when unique_violation then raise exception 'That username is taken';
end $$;
create function get_pet(p_viewer uuid, p_username text) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare t uuid; begin
  perform k_own(p_viewer);
  select id into t from pets where username=lower(p_username);
  if t is null or not k_visible_pet(t) then return null; end if;
  return k_pet(t) || jsonb_build_object(
    'followers',(select count(*) from follows where followed=t and status='accepted'),
    'following',(select count(*) from follows where follower=t and status='accepted'),
    'follow',(select status from follows where follower=p_viewer and followed=t),
    'match_id',(select id from matches where status='active' and pet_a=least(p_viewer,t) and pet_b=greatest(p_viewer,t)),
    'interest_sent',exists(select 1 from interests where from_pet=p_viewer and to_pet=t and status<>'accepted'),
    'posts',coalesce((select jsonb_agg(jsonb_build_object('id',id,'image',image) order by created_at desc) from (select * from posts where pet_id=t and k_visible_post(id) order by created_at desc limit 60) s),'[]'));
end $$;

-- ---------- discover and matching ----------
create function discover(p_pet uuid, p_filters jsonb default '{}') returns jsonb language plpgsql stable security definer set search_path=public as $$
declare me pets; begin
  perform k_own(p_pet); select * into me from pets where id=p_pet;
  return coalesce((select jsonb_agg(k_pet(id)) from (
    select x.id from pets x where x.parent_id<>me.parent_id and k_visible_pet(x.id)
      and (p_filters->>'species' is null or x.species=p_filters->>'species')
      and (p_filters->>'district' is null or x.district=p_filters->>'district')
      and (p_filters->>'size' is null or x.size=p_filters->>'size')
      and (p_filters->>'sex' is null or x.sex=p_filters->>'sex')
      and (p_filters->>'energy' is null or x.energy=p_filters->>'energy')
      and (p_filters->>'purpose' is null or (p_filters->>'purpose')=any(x.purposes))
      and (p_filters->>'q' is null or x.name ilike '%'||(p_filters->>'q')||'%' or x.breed ilike '%'||(p_filters->>'q')||'%' or x.username ilike '%'||(p_filters->>'q')||'%')
      and not exists(select 1 from passes where from_pet=p_pet and to_pet=x.id and created_at > now()-interval '30 days')
      and not exists(select 1 from interests where from_pet=p_pet and to_pet=x.id)
      and not exists(select 1 from matches where pet_a=least(p_pet,x.id) and pet_b=greatest(p_pet,x.id))
    order by (x.district=me.district) desc, (x.species=me.species) desc, (x.energy=me.energy) desc, x.created_at desc
    limit 20) s),'[]');
end $$;
create function pass_pet(p_pet uuid, p_target uuid) returns void language plpgsql security definer set search_path=public as $$
begin perform k_own(p_pet); insert into passes values(p_pet,p_target) on conflict(from_pet,to_pet) do update set created_at=now(); end $$;
create function undo_pass(p_pet uuid, p_target uuid) returns void language plpgsql security definer set search_path=public as $$
begin perform k_own(p_pet); delete from passes where from_pet=p_pet and to_pet=p_target; end $$;
create function express_interest(p_pet uuid, p_target uuid, p_note text default '') returns jsonb language plpgsql security definer set search_path=public as $$
declare m uuid; begin
  perform k_own(p_pet);
  if not k_visible_pet(p_target) or exists(select 1 from pets where id=p_target and parent_id=auth.uid()) then raise exception 'That pet is not available'; end if;
  -- lock the pair so two simultaneous likes cannot both miss each other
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
create function requests(p_pet uuid) returns jsonb language plpgsql stable security definer set search_path=public as $$
begin perform k_own(p_pet); return jsonb_build_object(
  'incoming',coalesce((select jsonb_agg(jsonb_build_object('pet',k_pet(from_pet),'note',note) order by created_at desc) from interests where to_pet=p_pet and status='pending' and k_visible_pet(from_pet)),'[]'),
  -- a declined request still reads as waiting to its sender
  'sent',coalesce((select jsonb_agg(jsonb_build_object('pet',k_pet(to_pet)) order by created_at desc) from interests where from_pet=p_pet and status<>'accepted' and k_visible_pet(to_pet)),'[]'));
end $$;
create function respond_interest(p_pet uuid, p_from uuid, p_accept boolean) returns jsonb language plpgsql security definer set search_path=public as $$
declare m uuid; begin
  perform k_own(p_pet);
  perform pg_advisory_xact_lock(hashtext(least(p_pet,p_from)::text || greatest(p_pet,p_from)::text));
  if not exists(select 1 from interests where from_pet=p_from and to_pet=p_pet and status='pending') or not k_visible_pet(p_from) then raise exception 'That request is no longer available'; end if;
  if p_accept then m := k_match(p_pet,p_from); else update interests set status='declined' where from_pet=p_from and to_pet=p_pet; end if;
  return jsonb_build_object('match_id',m);
end $$;
create function withdraw_interest(p_pet uuid, p_target uuid) returns void language plpgsql security definer set search_path=public as $$
begin perform k_own(p_pet); delete from interests where from_pet=p_pet and to_pet=p_target and status='pending'; end $$;
create function my_matches(p_pet uuid) returns jsonb language plpgsql stable security definer set search_path=public as $$
begin perform k_own(p_pet); return coalesce((select jsonb_agg(row_to_json(s) order by s.at desc) from (
  select m.id match_id, k_pet(o.id) pet,
    (select body from messages where match_id=m.id order by id desc limit 1) last,
    coalesce((select created_at from messages where match_id=m.id order by id desc limit 1), m.created_at) at,
    (select count(*) from messages where match_id=m.id and sender_pet<>p_pet and read_at is null) unread
  from matches m join pets o on o.id = case when m.pet_a=p_pet then m.pet_b else m.pet_a end
  where m.status='active' and p_pet in (m.pet_a,m.pet_b) and k_visible_pet(o.id)) s),'[]');
end $$;
create function unmatch(p_match uuid) returns void language plpgsql security definer set search_path=public as $$
begin perform k_my_side(p_match); update matches set status='ended' where id=p_match; delete from messages where match_id=p_match; delete from playdates where match_id=p_match; end $$;

-- ---------- chat and playdates ----------
create function chat(p_match uuid) returns jsonb language plpgsql security definer set search_path=public as $$
declare mine uuid := k_my_side(p_match); begin
  update messages set read_at=now() where match_id=p_match and sender_pet<>mine and read_at is null;
  return jsonb_build_object('my_pet',mine,
    'other',(select k_pet(case when pet_a=mine then pet_b else pet_a end) from matches where id=p_match),
    'messages',coalesce((select jsonb_agg(jsonb_build_object('id',id,'mine',sender_pet=mine,'body',body,'at',created_at) order by id) from (select * from messages where match_id=p_match order by id desc limit 100) s),'[]'),
    'playdates',coalesce((select jsonb_agg(jsonb_build_object('id',id,'place',place,'starts_at',starts_at,'status',status,'mine',proposed_by=mine) order by starts_at) from playdates where match_id=p_match and status<>'cancelled' and starts_at > now()-interval '1 day'),'[]'));
end $$;
create function send_message(p_match uuid, p_body text) returns void language plpgsql security definer set search_path=public as $$
declare mine uuid := k_my_side(p_match); begin
  perform k_limit('message', 40, interval '1 minute');
  insert into messages(match_id,sender_pet,body) values(p_match,mine,trim(p_body));
  perform k_notify((select case when pet_a=mine then pet_b else pet_a end from matches where id=p_match),'message',mine,p_match); end $$;
create function propose_playdate(p_match uuid, p_place text, p_at timestamptz) returns void language plpgsql security definer set search_path=public as $$
declare mine uuid := k_my_side(p_match); begin
  if p_at <= now() then raise exception 'Choose a time in the future'; end if;
  perform k_limit('playdate', 10, interval '1 day');
  insert into playdates(match_id,proposed_by,place,starts_at) values(p_match,mine,trim(p_place),p_at);
  perform k_notify((select case when pet_a=mine then pet_b else pet_a end from matches where id=p_match),'playdate',mine,p_match); end $$;
create function answer_playdate(p_id uuid, p_confirm boolean) returns void language plpgsql security definer set search_path=public as $$
declare d playdates; mine uuid; begin
  select * into d from playdates where id=p_id; if d.id is null then raise exception 'Plan not found'; end if;
  mine := k_my_side(d.match_id);
  if p_confirm and d.proposed_by=mine then raise exception 'The other parent needs to confirm'; end if;
  update playdates set status = case when p_confirm then 'confirmed' else 'cancelled' end where id=p_id; end $$;

-- ---------- social ----------
create function follow_pet(p_pet uuid, p_target uuid) returns text language plpgsql security definer set search_path=public as $$
declare s text; begin
  perform k_own(p_pet);
  if exists(select 1 from follows where follower=p_pet and followed=p_target) then delete from follows where follower=p_pet and followed=p_target; return null; end if;
  if not k_visible_pet(p_target) or exists(select 1 from pets where id=p_target and parent_id=auth.uid()) then raise exception 'That pet is not available'; end if;
  perform k_limit('follow', 100, interval '1 day');
  select case when private then 'pending' else 'accepted' end into s from pets where id=p_target;
  insert into follows values(p_pet,p_target,s);
  perform k_notify(p_target, case when s='pending' then 'follow_request' else 'follow' end, p_pet); return s; end $$;
create function follow_requests(p_pet uuid) returns jsonb language plpgsql stable security definer set search_path=public as $$
begin perform k_own(p_pet); return coalesce((select jsonb_agg(k_pet(follower)) from follows where followed=p_pet and status='pending' and k_visible_pet(follower)),'[]'); end $$;
create function answer_follow(p_pet uuid, p_follower uuid, p_accept boolean) returns void language plpgsql security definer set search_path=public as $$
begin perform k_own(p_pet);
  if p_accept then update follows set status='accepted' where followed=p_pet and follower=p_follower and status='pending';
  else delete from follows where followed=p_pet and follower=p_follower; end if; end $$;
create function create_post(p_pet uuid, p_image text, p_caption text, p_audience text) returns uuid language plpgsql security definer set search_path=public as $$
declare r uuid; begin
  perform k_own(p_pet);
  if split_part(p_image,'/',1) <> auth.uid()::text then raise exception 'Invalid photo'; end if;
  perform k_limit('post', 20, interval '1 day');
  insert into posts(pet_id,image,caption,audience) values(p_pet,p_image,coalesce(trim(p_caption),''),p_audience) returning id into r; return r; end $$;
create function delete_post(p_post uuid) returns void language plpgsql security definer set search_path=public as $$
begin delete from posts s using pets x where s.id=p_post and x.id=s.pet_id and x.parent_id=k_parent(); if not found then raise exception 'Not your post'; end if; end $$;
create function feed(p_pet uuid, p_before timestamptz default null) returns jsonb language plpgsql stable security definer set search_path=public as $$
begin perform k_own(p_pet); return coalesce((select jsonb_agg(row_to_json(t) order by t.created_at desc) from (
  select s.id, s.image, s.caption, s.created_at, k_pet(s.pet_id) pet,
    (select count(*) from likes where post_id=s.id) likes,
    exists(select 1 from likes where post_id=s.id and pet_id=p_pet) liked,
    (select count(*) from comments c where c.post_id=s.id and k_visible_pet(c.pet_id)) comments
  from posts s join pets x on x.id=s.pet_id
  where (x.parent_id=auth.uid() or exists(select 1 from follows f where f.follower=p_pet and f.followed=s.pet_id and f.status='accepted'))
    and k_visible_post(s.id) and (p_before is null or s.created_at < p_before)
  order by s.created_at desc limit 10) t),'[]'); end $$;
create function toggle_like(p_pet uuid, p_post uuid) returns void language plpgsql security definer set search_path=public as $$
begin perform k_own(p_pet);
  if not k_visible_post(p_post) then raise exception 'Post not available'; end if;
  delete from likes where post_id=p_post and pet_id=p_pet;
  if not found then insert into likes values(p_post,p_pet) on conflict do nothing; end if; end $$;
create function get_comments(p_post uuid) returns jsonb language plpgsql stable security definer set search_path=public as $$
begin perform k_parent(); if not k_visible_post(p_post) then raise exception 'Post not available'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id',id,'body',body,'pet',k_pet(pet_id)) order by created_at) from comments where post_id=p_post and k_visible_pet(pet_id)),'[]'); end $$;
create function add_comment(p_pet uuid, p_post uuid, p_body text) returns void language plpgsql security definer set search_path=public as $$
begin perform k_own(p_pet); if not k_visible_post(p_post) then raise exception 'Post not available'; end if;
  perform k_limit('comment', 20, interval '1 minute');
  insert into comments(post_id,pet_id,body) values(p_post,p_pet,trim(p_body));
  perform k_notify((select pet_id from posts where id=p_post),'comment',p_pet); end $$;

-- ---------- safety, notifications, account ----------
create function block_parent_of(p_target uuid) returns void language plpgsql security definer set search_path=public as $$
declare me uuid := k_parent(); o uuid; begin
  select parent_id into o from pets where id=p_target; if o is null or o=me then raise exception 'Cannot block that profile'; end if;
  insert into blocks values(me,o) on conflict do nothing;
  delete from follows f using pets a, pets b where f.follower=a.id and f.followed=b.id and ((a.parent_id=me and b.parent_id=o) or (a.parent_id=o and b.parent_id=me));
  update matches m set status='ended' from pets a, pets b where m.pet_a=a.id and m.pet_b=b.id and ((a.parent_id=me and b.parent_id=o) or (a.parent_id=o and b.parent_id=me)); end $$;
create function my_blocks() returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce(jsonb_agg(jsonb_build_object('parent_id',b.blocked,'pets',(select string_agg(name,', ') from pets where parent_id=b.blocked))),'[]') from blocks b where b.blocker=k_parent() $$;
create function unblock(p_parent uuid) returns void language sql security definer set search_path=public as $$
  delete from blocks where blocker=k_parent() and blocked=p_parent $$;
create function report_pet(p_pet uuid, p_reason text, p_post uuid default null) returns void language plpgsql security definer set search_path=public as $$
declare me uuid := k_parent(); begin
  if not k_visible_pet(p_pet) then raise exception 'That pet is not available'; end if;
  if p_post is not null and not exists(select 1 from posts where id=p_post and pet_id=p_pet) then raise exception 'Invalid report'; end if;
  perform k_limit('report', 10, interval '1 day');
  insert into reports(reporter,pet_id,post_id,reason) values(me,p_pet,p_post,p_reason); end $$;
create function get_notifications() returns jsonb language plpgsql security definer set search_path=public as $$
declare me uuid := k_parent(); r jsonb; begin
  select coalesce(jsonb_agg(row_to_json(s)),'[]') into r from (
    select id, kind, match_id, created_at, read_at is null as unread, k_pet(actor_pet) pet from notifications
    where parent_id=me and k_visible_pet(actor_pet) order by id desc limit 50) s;
  update notifications set read_at=now() where parent_id=me and read_at is null; return r; end $$;
create function my_media() returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce(jsonb_agg(p),'[]') from (select photo p from pets where parent_id=k_uid() and photo is not null
    union select s.image from posts s join pets x on x.id=s.pet_id where x.parent_id=k_uid()) q $$;
create function delete_my_account(p_confirm text) returns void language plpgsql security definer set search_path=public as $$
declare u uuid := k_uid(); begin
  if p_confirm is distinct from 'DELETE' then raise exception 'Type DELETE to confirm'; end if;
  delete from rate_events where user_id=u; delete from auth.users where id=u; end $$;

-- ---------- moderation ----------
create function k_staff() returns uuid language plpgsql stable security definer set search_path=public as $$
begin if not exists(select 1 from staff where user_id=k_uid()) then raise exception 'Staff only'; end if; return auth.uid(); end $$;
create function mod_queue() returns jsonb language plpgsql stable security definer set search_path=public as $$
begin perform k_staff(); return coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'reason',r.reason,'at',r.created_at,'pet',x.name,'username',x.username,'bio',x.bio,'caption',s.caption,'has_post',r.post_id is not null)
  order by (r.reason='Animal welfare concern') desc, r.created_at) from reports r join pets x on x.id=r.pet_id left join posts s on s.id=r.post_id where r.status='open'),'[]'); end $$;
create function mod_act(p_report uuid, p_action text, p_note text) returns void language plpgsql security definer set search_path=public as $$
declare me uuid := k_staff(); r reports; begin
  if coalesce(trim(p_note),'')='' then raise exception 'Add a reason'; end if;
  if p_action not in ('dismiss','hide_post','hide_pet','suspend') then raise exception 'Unknown action'; end if;
  select * into r from reports where id=p_report and status='open'; if r.id is null then raise exception 'Report already handled'; end if;
  if p_action='hide_post' then if r.post_id is null then raise exception 'No post on this report'; end if; update posts set hidden=true where id=r.post_id; end if;
  if p_action='hide_pet' then update pets set hidden=true where id=r.pet_id; end if;
  if p_action='suspend' then update parents set suspended=true where id=(select parent_id from pets where id=r.pet_id); end if;
  update reports set status=p_action where id=p_report;
  insert into moderation_actions(actor,report_id,action,note) values(me,p_report,p_action,trim(p_note)); end $$;

-- ---------- permissions: nothing is callable unless listed here ----------
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig, p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.proname !~ '^k_' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
