-- The auth.users trigger creates profiles. Clients never call it directly.
revoke execute on function public.create_profile() from public, anon, authenticated;

-- Set the same grants on projects with and without automatic API grants.
revoke all on public.profiles, public.trips from public, anon, authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.trips to authenticated;
