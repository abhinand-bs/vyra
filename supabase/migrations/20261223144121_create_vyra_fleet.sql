-- Independent synthetic training inventory and revisioned case documents.
create table public.vyra_aircraft (
  tail text primary key check (tail ~ '^PX-[0-9]{3}$'),
  model text not null,
  station text not null,
  hangar text not null,
  simulated boolean not null default true check (simulated)
);
alter table public.vyra_aircraft enable row level security;
revoke all privileges on table public.vyra_aircraft from public, anon, authenticated;
grant select on public.vyra_aircraft to service_role;
insert into public.vyra_aircraft(tail,model,station,hangar)
select 'PX-'||(101+i), (array['Aster 900','Nova 320','Vela 70','Kestrel 42'])[i%4+1],
(array['Bengaluru','Mumbai','Hyderabad','Delhi','Kochi','Chennai'])[(i+i/4)%6+1],
'H'||lpad((1+i/4)::text,2,'0') from generate_series(0,119) i;
create table public.vyra_fleet (
  tail text primary key references public.vyra_aircraft(tail),
  rev integer not null check (rev > 0),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'
    and payload ? 'bays' and payload ? 'log' and payload ? 'rev'
    and jsonb_typeof(payload->'bays')='object'
    and jsonb_typeof(payload->'log')='array'
    and jsonb_array_length(payload->'log')<=100
    and (payload->>'rev')::int = rev)
);
alter table public.vyra_fleet enable row level security;
revoke all privileges on table public.vyra_fleet from public, anon, authenticated;
grant select, insert, update on public.vyra_fleet to service_role;
create policy operator_catalog on public.vyra_aircraft for select to service_role using (true);
create policy operator_snapshot on public.vyra_fleet for all to service_role using (true) with check (true);
