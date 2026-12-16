-- Direct API access may edit only unsent drafts during the pilot.
create policy pilot_email_draft_insert on public.emails as restrictive for insert to authenticated with check (
  status='draft' and not is_sent and sent_at is null and resend_id is null and provider_message_id is null
  and opened_at is null and clicked_at is null and delivered_at is null and bounced_at is null and complained_at is null
  and replied_at is null and unsubscribed_at is null and deferred_at is null and scheduled_at is null and idempotency_key is null
);
create policy pilot_email_draft_update on public.emails as restrictive for update to authenticated using (status='draft' and not is_sent) with check (
  status='draft' and not is_sent and sent_at is null and resend_id is null and provider_message_id is null
  and opened_at is null and clicked_at is null and delivered_at is null and bounced_at is null and complained_at is null
  and replied_at is null and unsubscribed_at is null and deferred_at is null and scheduled_at is null and idempotency_key is null
);
create policy pilot_email_draft_delete on public.emails as restrictive for delete to authenticated using (status='draft' and not is_sent);
-- A stage cannot represent both terminal outcomes.
alter table public.pipeline_stages add constraint pipeline_stage_single_terminal_outcome check (not (is_won and is_lost));
-- Don't silently reinterpret existing deals if the outcome of a populated stage is edited.
create or replace function vanessa_private.protect_populated_stage_outcome() returns trigger language plpgsql set search_path='' as $$
begin
  if (new.is_won is distinct from old.is_won or new.is_lost is distinct from old.is_lost)
    and exists(select 1 from public.deals where stage_id=old.id)
  then raise exception 'Move all deals out of this stage before changing its terminal outcome'; end if;
  return new;
end $$;
revoke all on function vanessa_private.protect_populated_stage_outcome() from public,anon,authenticated;
create trigger protect_populated_stage_outcome before update of is_won,is_lost on public.pipeline_stages for each row execute function vanessa_private.protect_populated_stage_outcome();
-- Derive deal outcome from the selected stage, and retain real age on non-moves.
create or replace function vanessa_private.sync_deal_stage_outcome() returns trigger language plpgsql set search_path='' as $$
declare stage_won boolean; stage_lost boolean;
begin
  select is_won,is_lost into stage_won,stage_lost from public.pipeline_stages where id=new.stage_id and pipeline_id=new.pipeline_id and user_id=new.user_id;
  if not found then raise exception 'Invalid deal stage'; end if;
  new.status := case when stage_won then 'won' when stage_lost then 'lost' else 'open' end;
  if TG_OP='UPDATE' and new.stage_id=old.stage_id then
    new.stage_changed_at:=old.stage_changed_at;
    new.won_at:=old.won_at;
    new.lost_at:=old.lost_at;
  else
    new.stage_changed_at:=now();
    new.won_at:=case when stage_won then now() else null end;
    new.lost_at:=case when stage_lost then now() else null end;
  end if;
  if not stage_lost then new.lost_reason:=null;new.lost_notes:=null; end if;
  return new;
end $$;
revoke all on function vanessa_private.sync_deal_stage_outcome() from public,anon,authenticated;
create trigger sync_deal_stage_outcome before insert or update on public.deals for each row execute function vanessa_private.sync_deal_stage_outcome();