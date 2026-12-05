-- Synthetic prerequisites only, used by an empty disposable PostgreSQL cluster.
create role auth_owner login password 'fixture-only' createrole;
create schema auth authorization auth_owner;
create extension if not exists pgcrypto;
create extension if not exists "uuid-ossp";
alter role auth_owner set search_path to auth,public;
create role anon;
create role authenticated;
create role service_role bypassrls;
create role authenticator login password 'fixture-only';
grant anon,authenticated,service_role to authenticator;
create table public.club_members (
 id uuid primary key, nickname text, is_active boolean, updated_at timestamptz default now()
);
grant select on public.club_members to service_role;
