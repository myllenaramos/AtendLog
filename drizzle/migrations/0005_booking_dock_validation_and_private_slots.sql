CREATE OR REPLACE FUNCTION public.busy_slots() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT CASE WHEN auth.uid() IS NULL OR public.my_role() IS NULL THEN '[]'::jsonb ELSE coalesce((SELECT jsonb_agg(CASE WHEN e->>'createdBy'=auth.uid()::text AND EXISTS (SELECT 1 FROM auth.users WHERE id=auth.uid() AND email_confirmed_at IS NOT NULL) THEN (e-'mine')||jsonb_build_object('mine',true) ELSE jsonb_build_object('id',e->>'id','date',e->>'date','start',e->>'start','end',e->>'end','dock',e->>'dock','type',e->>'type') END) FROM public.app_state s,jsonb_array_elements(s.value) e WHERE s.key='data' AND (e->>'status' IS DISTINCT FROM 'Cancelado' OR e->>'createdBy'=auth.uid()::text)), '[]'::jsonb) END $$;
REVOKE EXECUTE ON FUNCTION public.busy_slots() FROM public,anon;
GRANT EXECUTE ON FUNCTION public.busy_slots() TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.validate_docks_state() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN IF NEW.key='docks' THEN IF jsonb_typeof(NEW.value)<>'array' THEN RAISE EXCEPTION 'Cadastro de docas inválido.'; END IF; IF EXISTS(SELECT 1 FROM jsonb_array_elements(NEW.value) d WHERE coalesce(trim(d->>'name'),'')='' OR coalesce(d->>'op','') NOT IN ('Recebimento','Expedição','Ambos')) THEN RAISE EXCEPTION 'Informe nome e operação da doca.'; END IF; IF EXISTS(SELECT 1 FROM jsonb_array_elements(NEW.value) d GROUP BY lower(trim(d->>'name')) HAVING count(*)>1) THEN RAISE EXCEPTION 'Não são permitidos nomes de doca repetidos.'; END IF; END IF; RETURN NEW; END $$;
CREATE TRIGGER validate_docks_state BEFORE INSERT OR UPDATE ON public.app_state FOR EACH ROW EXECUTE FUNCTION public.validate_docks_state();
CREATE OR REPLACE FUNCTION public.create_booking(b jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE cur jsonb; nb jsonb; seq bigint; ds jsonb; st jsonb; bl jsonb; cfg jsonb; wd int; sm int; em int;
BEGIN
IF auth.uid() IS NULL OR NOT(public.has_role(auth.uid(),'transporter') OR public.has_role(auth.uid(),'admin')) THEN RAISE EXCEPTION 'Sem permissão'; END IF;
IF NOT EXISTS(SELECT 1 FROM auth.users WHERE id=auth.uid() AND email_confirmed_at IS NOT NULL) THEN RAISE EXCEPTION 'Confirme o e-mail da sua conta antes de agendar.'; END IF;
IF coalesce(b->>'type','') NOT IN ('Expedição','Recebimento') OR coalesce(b->>'date','') !~ '^\d{4}-\d{2}-\d{2}$' OR coalesce(b->>'start','') !~ '^([01]\d|2[0-3]):[0-5]\d$' OR coalesce(b->>'end','') !~ '^(([01]\d|2[0-3]):[0-5]\d|24:00)$' OR coalesce(trim(b->>'dock'),'')='' THEN RAISE EXCEPTION 'Dados da janela inválidos.'; END IF;
sm:=split_part(b->>'start',':',1)::int*60+split_part(b->>'start',':',2)::int; em:=split_part(b->>'end',':',1)::int*60+split_part(b->>'end',':',2)::int;
IF em-sm<>60 THEN RAISE EXCEPTION 'A janela deve ter exatamente 1 hora.'; END IF;
PERFORM pg_advisory_xact_lock(hashtext('atendlog_booking'));
SELECT value INTO ds FROM public.app_state WHERE key='docks';
IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce(ds,'[]'::jsonb)) d WHERE d->>'name'=trim(b->>'dock') AND d->>'active'='true' AND d->>'op' IN (b->>'type','Ambos') AND (coalesce(jsonb_array_length(d->'vehicles'),0)=0 OR coalesce(d->'vehicles','[]'::jsonb) ? coalesce(b->>'vehicle',''))) THEN RAISE EXCEPTION 'Doca inativa ou incompatível com a operação ou veículo.'; END IF;
SELECT value INTO st FROM public.app_state WHERE key='settings'; cfg:=coalesce(st->(b->>'type'),st,'{"start":"00:00","end":"24:00","days":[0,1,2,3,4,5,6]}'::jsonb); wd:=extract(dow FROM (b->>'date')::date)::int;
IF NOT coalesce(cfg->'days','[0,1,2,3,4,5,6]'::jsonb) @> jsonb_build_array(wd) OR b->>'start'<coalesce(cfg->>'start','00:00') OR b->>'end'>coalesce(cfg->>'end','24:00') OR (sm-(split_part(coalesce(cfg->>'start','00:00'),':',1)::int*60+split_part(coalesce(cfg->>'start','00:00'),':',2)::int))%60<>0 THEN RAISE EXCEPTION 'Horário fora do expediente desta operação.'; END IF;
SELECT value INTO bl FROM public.app_state WHERE key='blocks';
IF EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce(bl,'[]'::jsonb)) k WHERE (k->>'op' IS NULL OR k->>'op' IN ('Ambos',b->>'type')) AND ((k->>'mode'='date' AND k->>'date'=b->>'date') OR (k->>'mode'='weekly' AND k->'days' @> jsonb_build_array(wd))) AND b->>'start'<k->>'end' AND b->>'end'>k->>'start') THEN RAISE EXCEPTION 'Horário bloqueado para esta operação.'; END IF;
INSERT INTO public.app_state(key,value) VALUES('data','[]'::jsonb) ON CONFLICT(key) DO NOTHING;
SELECT value INTO cur FROM public.app_state WHERE key='data' FOR UPDATE;
IF EXISTS(SELECT 1 FROM jsonb_array_elements(cur) e WHERE e->>'status' IS DISTINCT FROM 'Cancelado' AND e->>'date'=b->>'date' AND lower(coalesce(e->>'dock',''))=lower(trim(b->>'dock')) AND b->>'start'<e->>'end' AND b->>'end'>e->>'start') THEN RAISE EXCEPTION 'Já existe agendamento nessa doca e nesse horário.'; END IF;
SELECT coalesce(max(substring(e->>'doc' FROM '^DT-(\d+)$')::bigint),0)+1 INTO seq FROM jsonb_array_elements(cur) e;
nb:=(b-'mine'-'createdBy'-'status')||jsonb_build_object('id',gen_random_uuid()::text,'createdBy',auth.uid()::text,'status','Agendado','doc','DT-'||lpad(seq::text,6,'0'));
UPDATE public.app_state SET value=cur||jsonb_build_array(nb),updated_at=now() WHERE key='data'; RETURN nb;
END $$;
REVOKE EXECUTE ON FUNCTION public.create_booking(jsonb) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.create_booking(jsonb) TO authenticated,service_role;