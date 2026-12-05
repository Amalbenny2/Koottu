-- Koottu schema. All client access goes through the functions in 0002; tables are closed to clients.
create table parents(
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  district text not null,
  bio text not null default '' check (char_length(bio) <= 200),
  adult_confirmed_at timestamptz not null default now(),
  suspended boolean not null default false,
  created_at timestamptz not null default now());

create table pets(
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references parents(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,24}$'),
  name text not null check (char_length(name) between 1 and 40),
  species text not null check (species in ('Dog','Cat','Bird','Rabbit','Other')),
  breed text not null default 'Mixed breed' check (char_length(breed) <= 60),
  birth_date date not null check (birth_date <= current_date and birth_date > date '1980-01-01'),
  sex text not null check (sex in ('Female','Male')),
  size text not null check (size in ('Small','Medium','Large')),
  energy text not null check (energy in ('Low','Medium','High')),
  traits text[] not null default '{}' check (cardinality(traits) <= 6),
  purposes text[] not null default '{Friendship}' check (purposes <@ array['Friendship','Playdate','Companionship'] and cardinality(purposes) >= 1),
  bio text not null default '' check (char_length(bio) <= 160),
  district text not null,
  photo text,
  private boolean not null default false,
  hidden boolean not null default false,
  created_at timestamptz not null default now());
create index on pets(parent_id);
create index on pets(species, district) where not hidden;

create table follows(
  follower uuid not null references pets(id) on delete cascade,
  followed uuid not null references pets(id) on delete cascade,
  status text not null check (status in ('pending','accepted')),
  created_at timestamptz not null default now(),
  primary key(follower, followed), check (follower <> followed));
create index on follows(followed);

create table posts(
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references pets(id) on delete cascade,
  image text not null,
  caption text not null default '' check (char_length(caption) <= 300),
  audience text not null default 'followers' check (audience in ('followers','everyone')),
  hidden boolean not null default false,
  created_at timestamptz not null default now());
create index on posts(pet_id, created_at desc);
create index on posts(created_at desc);

create table likes(post_id uuid references posts(id) on delete cascade, pet_id uuid references pets(id) on delete cascade, primary key(post_id, pet_id));
create table comments(
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references posts(id) on delete cascade,
  pet_id uuid not null references pets(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 300),
  created_at timestamptz not null default now());
create index on comments(post_id, created_at);

create table interests(
  from_pet uuid not null references pets(id) on delete cascade,
  to_pet uuid not null references pets(id) on delete cascade,
  note text not null default '' check (char_length(note) <= 200),
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at timestamptz not null default now(),
  primary key(from_pet, to_pet), check (from_pet <> to_pet));
create index on interests(to_pet, status);
create table passes(from_pet uuid references pets(id) on delete cascade, to_pet uuid references pets(id) on delete cascade, created_at timestamptz not null default now(), primary key(from_pet,to_pet));

create table matches(
  id uuid primary key default gen_random_uuid(),
  pet_a uuid not null references pets(id) on delete cascade,
  pet_b uuid not null references pets(id) on delete cascade,
  status text not null default 'active' check (status in ('active','ended')),
  created_at timestamptz not null default now(),
  unique(pet_a, pet_b), check (pet_a < pet_b));
create index on matches(pet_b);

create table messages(
  id bigint generated always as identity primary key,
  match_id uuid not null references matches(id) on delete cascade,
  sender_pet uuid not null references pets(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  read_at timestamptz,
  created_at timestamptz not null default now());
create index on messages(match_id, id);

create table playdates(
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references matches(id) on delete cascade,
  proposed_by uuid not null references pets(id) on delete cascade,
  place text not null check (char_length(place) between 3 and 120),
  starts_at timestamptz not null,
  status text not null default 'proposed' check (status in ('proposed','confirmed','cancelled')),
  created_at timestamptz not null default now());

create table blocks(blocker uuid references parents(id) on delete cascade, blocked uuid references parents(id) on delete cascade, created_at timestamptz not null default now(), primary key(blocker,blocked));
create table staff(user_id uuid primary key references auth.users(id) on delete cascade);
create table reports(
  id uuid primary key default gen_random_uuid(),
  reporter uuid references parents(id) on delete set null,
  pet_id uuid references pets(id) on delete cascade,
  post_id uuid references posts(id) on delete set null,
  reason text not null check (reason in ('Spam or selling pets','Animal welfare concern','Abusive messages','Fake or stolen photos')),
  status text not null default 'open',
  created_at timestamptz not null default now());
create table moderation_actions(id bigint generated always as identity primary key, actor uuid, report_id uuid, action text not null, note text not null, created_at timestamptz not null default now());
create table notifications(
  id bigint generated always as identity primary key,
  parent_id uuid not null references parents(id) on delete cascade,
  kind text not null,
  actor_pet uuid references pets(id) on delete cascade,
  match_id uuid references matches(id) on delete cascade,
  read_at timestamptz,
  created_at timestamptz not null default now());
create index on notifications(parent_id, id desc);
create table rate_events(user_id uuid not null, kind text not null, at timestamptz not null default now());
create index on rate_events(user_id, kind, at);

-- Row Level Security with no policies = clients cannot touch any table directly.
do $$ declare t text; begin
  foreach t in array array['parents','pets','follows','posts','likes','comments','interests','passes','matches','messages','playdates','blocks','staff','reports','moderation_actions','notifications','rate_events'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;
