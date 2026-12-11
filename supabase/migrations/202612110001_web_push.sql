-- Suscripciones y cola privadas: no se exponen mediante PostgREST.
create schema if not exists gatherly_private;
revoke all on schema gatherly_private from public, anon, authenticated;

create table gatherly_private.push_config (
  singleton boolean primary key default true check (singleton),
  vapid_public_key text not null,
  vapid_private_secret_id uuid not null,
  dispatch_secret_id uuid not null,
  vapid_subject text not null,
  dispatcher_url text
);

create table gatherly_private.push_subscriptions (
  id bigint generated always as identity primary key,
  user_id bigint not null references public.usuarios(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index push_subscriptions_user on gatherly_private.push_subscriptions(user_id);

create table gatherly_private.push_deliveries (
  id bigint generated always as identity primary key,
  notification_id bigint not null references public.notificaciones(id) on delete cascade,
  subscription_id bigint not null references gatherly_private.push_subscriptions(id) on delete cascade,
  state text not null default 'pending' check (state in ('pending','processing','sent','skipped','failed')),
  attempts integer not null default 0,
  available_at timestamptz not null default now(),
  locked_until timestamptz,
  sent_at timestamptz,
  last_status integer,
  unique(notification_id,subscription_id)
);
create index push_deliveries_pending on gatherly_private.push_deliveries(available_at) where state in ('pending','processing');

alter table gatherly_private.push_config enable row level security;
alter table gatherly_private.push_subscriptions enable row level security;
alter table gatherly_private.push_deliveries enable row level security;
revoke all on all tables in schema gatherly_private from public, anon, authenticated;
revoke all on all sequences in schema gatherly_private from public, anon, authenticated;

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

-- pg_net inicia la petición después del commit. Así nunca se envían eventos revertidos.
-- Vault conserva los secretos; la URL pública permite despertar el Web Service de Render.
create or replace function gatherly_private.wake_push_dispatcher()
returns void language plpgsql security definer set search_path = '' as $$
declare target text; secret text;
begin
  if not exists(select 1 from gatherly_private.push_deliveries
    where (state='pending' and available_at<=now()) or (state='processing' and locked_until<now())) then return; end if;
  select c.dispatcher_url,v.decrypted_secret into target,secret
    from gatherly_private.push_config c join vault.decrypted_secrets v on v.id=c.dispatch_secret_id where c.singleton;
  if target is null or secret is null then return; end if;
  perform net.http_post(url:=target,body:='{}'::jsonb,
    headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||secret),
    timeout_milliseconds:=90000);
exception when others then
  -- La cola permanece pendiente y cron volverá a intentarlo sin abortar la operación original.
  raise warning 'No se pudo despertar el servicio de notificaciones push.';
end;
$$;
revoke all on function gatherly_private.wake_push_dispatcher() from public, anon, authenticated;

create or replace function gatherly_private.enqueue_push_notifications()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into gatherly_private.push_deliveries(notification_id,subscription_id)
    select n.id,s.id from new_notifications n
    join gatherly_private.push_subscriptions s on s.user_id=n.destinatario_id
    join public.usuarios u on u.id=n.destinatario_id and u.activo
    where n.leida_en is null on conflict do nothing;
  perform gatherly_private.wake_push_dispatcher();
  return null;
end;
$$;
revoke all on function gatherly_private.enqueue_push_notifications() from public, anon, authenticated;
create trigger enqueue_web_push after insert on public.notificaciones
  referencing new table as new_notifications for each statement
  execute function gatherly_private.enqueue_push_notifications();

-- Recupera envíos pendientes tras un reinicio o una caída temporal del proveedor.
select cron.schedule('gatherly-push-retry','* * * * *','select gatherly_private.wake_push_dispatcher()');
