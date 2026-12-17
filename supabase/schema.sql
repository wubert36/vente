-- App « Vente » : à coller dans Supabase > SQL Editor > Run.
-- 1) Remplace les 2 e-mails ci-dessous avant d'exécuter.

create table if not exists public.vente_allowed (email text primary key);
insert into public.vente_allowed (email) values
  ('EMAIL_1@exemple.ch'),
  ('EMAIL_2@exemple.ch')
on conflict do nothing;

create or replace function public.vente_is_allowed() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.vente_allowed where lower(email) = lower(auth.jwt() ->> 'email'));
$$;

create table if not exists public.vente_items (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid(),
  status text not null default 'brouillon' check (status in ('brouillon', 'en_ligne', 'vendu')),
  note text not null default '',
  listing jsonb not null default '{}'::jsonb,
  price numeric,
  photos text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.vente_allowed enable row level security;
alter table public.vente_items enable row level security;

drop policy if exists vente_items_all on public.vente_items;
create policy vente_items_all on public.vente_items for all to authenticated
  using (public.vente_is_allowed()) with check (public.vente_is_allowed());

-- Photos : bucket privé
insert into storage.buckets (id, name, public) values ('vente-photos', 'vente-photos', false)
on conflict (id) do nothing;

drop policy if exists vente_photos_all on storage.objects;
create policy vente_photos_all on storage.objects for all to authenticated
  using (bucket_id = 'vente-photos' and public.vente_is_allowed())
  with check (bucket_id = 'vente-photos' and public.vente_is_allowed());
