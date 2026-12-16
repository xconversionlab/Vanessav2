-- Temporary invite-only containment. Keep existing users and drafts intact.
revoke insert, update, delete, truncate, trigger, references on public.email_queue, public.email_events from anon, authenticated;
-- The former sender is reachable from old deployments; prevent their workers from claiming any email.
create schema if not exists vanessa_private;
revoke all on schema vanessa_private from public, anon, authenticated;
create or replace function vanessa_private.pause_outbound_claim() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'processing' then raise exception 'Outbound delivery is temporarily paused'; end if;
  return new;
end $$;
revoke all on function vanessa_private.pause_outbound_claim() from public, anon, authenticated;
drop trigger if exists vanessa_pause_outbound_claim on public.email_queue;
create trigger vanessa_pause_outbound_claim before insert or update on public.email_queue for each row execute function vanessa_private.pause_outbound_claim();

-- Close registration at the database boundary until Auth settings and invite issuance are verified.
create or replace function vanessa_private.pause_new_accounts() returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'Registration is temporarily closed for the private pilot';
end $$;
revoke all on function vanessa_private.pause_new_accounts() from public, anon, authenticated;
drop trigger if exists vanessa_pause_new_accounts on auth.users;
create trigger vanessa_pause_new_accounts before insert on auth.users for each row execute function vanessa_private.pause_new_accounts();

-- Pin founder authorization to the established, confirmed operator account.
insert into public.founder_admins (user_id,email,granted_by)
select id,lower(email),'production-security-hardening' from auth.users
where lower(email)='inboxofprithvi@gmail.com' and email_confirmed_at is not null
and not exists (select 1 from public.founder_admins f where f.user_id=auth.users.id);
