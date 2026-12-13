create table public.profiles(
 id uuid primary key references auth.users on delete cascade,
 full_name text not null default '',
 created_at timestamptz not null default now()
);
create function public.create_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.profiles(id,full_name) values(new.id,coalesce(new.raw_user_meta_data->>'full_name',''));
 return new;
end; $$;
create trigger new_profile after insert on auth.users for each row execute function public.create_profile();
create table public.trips(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users on delete cascade,
 title text not null check(length(title) between 1 and 160),
 destination text not null, start_date date not null,
 duration_days smallint not null check(duration_days between 1 and 7),
 traveler_count smallint not null check(traveler_count between 1 and 20),
 budget numeric not null check(budget>0), currency text not null check(currency in ('INR','USD','EUR','GBP')),
 preferences jsonb not null, estimated_total numeric not null check(estimated_total>=0),
 itinerary jsonb not null, created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create index trips_owner on public.trips(user_id,created_at desc);
alter table public.profiles enable row level security;
alter table public.trips enable row level security;
grant select,update on public.profiles to authenticated;
grant select,insert,update,delete on public.trips to authenticated;
create policy own_profile on public.profiles for all to authenticated using ((select auth.uid())=id) with check ((select auth.uid())=id);
create policy own_trips on public.trips for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
