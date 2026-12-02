-- No personal data: device id is random, name never leaves the phone.
create table if not exists participants (
  id uuid primary key,
  lang text not null,
  age_group text not null,
  district text not null,
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);

create table if not exists progress (
  participant_id uuid not null references participants(id) on delete cascade,
  lesson_id text not null,
  score int not null,
  total int not null,
  completed_at timestamptz not null default now(),
  primary key (participant_id, lesson_id)
);

drop index if exists progress_lesson_idx;

-- sha256 of a random secret kept on the device: only that device can write to its profile.
alter table participants add column if not exists profile_key text;
create index if not exists participants_created_idx on participants (created_at);
