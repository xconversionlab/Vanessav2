-- Pending complimentary grants are private and claimed once by a verified account.
CREATE TABLE IF NOT EXISTS vanessa_private.complimentary_grants (
 email text PRIMARY KEY CHECK (email = lower(trim(email))),
 claimed_user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(),
 claimed_at timestamptz
);
ALTER TABLE vanessa_private.complimentary_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON vanessa_private.complimentary_grants FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION vanessa_private.claim_complimentary_grant()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_id uuid; v_email text := lower(trim(NEW.email));
BEGIN
 IF NEW.email_confirmed_at IS NULL OR v_email IS NULL THEN RETURN NEW; END IF;
 PERFORM 1 FROM vanessa_private.complimentary_grants WHERE email=v_email AND claimed_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RETURN NEW; END IF;
 SELECT id INTO v_id FROM public.workspaces WHERE owner_user_id=NEW.id;
 IF v_id IS NULL THEN RETURN NEW; END IF;
 UPDATE public.workspace_subscriptions SET plan_id='scale',status='comped',is_complimentary=true,complimentary_reason='Complimentary full-feature partner access' WHERE workspace_id=v_id;
 IF NOT FOUND THEN RETURN NEW; END IF;
 UPDATE vanessa_private.complimentary_grants SET claimed_user_id=NEW.id,claimed_at=now() WHERE email=v_email;
 INSERT INTO public.admin_audit_logs(actor_email,action,target_type,target_id,details) VALUES ('system','complimentary_grant_claimed','workspace',v_id::text,jsonb_build_object('plan_id','scale'));
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION vanessa_private.claim_complimentary_grant() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_zz_claim_complimentary_grant AFTER INSERT OR UPDATE OF email_confirmed_at, email ON auth.users FOR EACH ROW EXECUTE FUNCTION vanessa_private.claim_complimentary_grant();