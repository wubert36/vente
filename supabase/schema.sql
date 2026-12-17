-- App « Vente » : déjà appliqué sur le projet Supabase (migrations vente_init + vente_private_check).
-- Pour un nouveau projet : remplace les 2 e-mails puis exécute dans SQL Editor.

create table if not exists public.vente_allowed (email text primary key);
alter table public.vente_allowed enable row level security; -- aucune policy : illisible via l'API
insert into public.vente_allowed (email) values ('EMAIL_1@exemple.ch'), ('EMAIL_2@exemple.ch') on conflict do nothing;

-- Contrôle d'accès dans un schéma privé (non exposé par l'API).
create schema if not exists private;
grant usage on schema private to authenticated;
create or replace function private.vente_is_allowed() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.vente_allowed where lower(email) = lower(auth.jwt() ->> 'email'));
$$;
revoke execute on function private.vente_is_allowed() from public, anon;
grant execute on function private.vente_is_allowed() to authenticated;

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
alter table public.vente_items enable row level security;
drop policy if exists vente_items_all on public.vente_items;
create policy vente_items_all on public.vente_items for all to authenticated
  using ((select private.vente_is_allowed())) with check ((select private.vente_is_allowed()));

insert into storage.buckets (id, name, public) values ('vente-photos', 'vente-photos', false) on conflict (id) do nothing;
drop policy if exists vente_photos_all on storage.objects;
create policy vente_photos_all on storage.objects for all to authenticated
  using (bucket_id = 'vente-photos' and (select private.vente_is_allowed()))
  with check (bucket_id = 'vente-photos' and (select private.vente_is_allowed()));
