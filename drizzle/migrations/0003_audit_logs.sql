CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  user_id uuid,
  user_email text,
  action text NOT NULL,
  details text
);
CREATE INDEX audit_logs_created_idx ON public.audit_logs (created_at DESC);
GRANT SELECT, INSERT ON public.audit_logs TO authenticated;
GRANT ALL ON public.audit_logs TO service_role;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read logs" ON public.audit_logs FOR SELECT TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Users log own access" ON public.audit_logs FOR INSERT TO authenticated
  WITH CHECK (user_id = (select auth.uid()) AND action IN ('Login','Logout'));

CREATE OR REPLACE FUNCTION public.log_app_state_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  em text;
  o jsonb := CASE WHEN TG_OP = 'UPDATE' THEN OLD.value ELSE '[]'::jsonb END;
  n jsonb := NEW.value;
  r record;
  lbl text;
BEGIN
  SELECT email INTO em FROM auth.users WHERE id = uid;
  IF NEW.key = 'data' AND jsonb_typeof(n) = 'array' AND jsonb_typeof(o) = 'array' THEN
    FOR r IN
      SELECT nb.e AS ne, ob.e AS oe FROM
        (SELECT e FROM jsonb_array_elements(n) e) nb
        FULL JOIN (SELECT e FROM jsonb_array_elements(o) e) ob ON nb.e->>'id' = ob.e->>'id'
      WHERE nb.e IS DISTINCT FROM ob.e
    LOOP
      lbl := concat_ws(' · ', coalesce(r.ne,r.oe)->>'date',
        (coalesce(r.ne,r.oe)->>'start') || '–' || (coalesce(r.ne,r.oe)->>'end'),
        coalesce(r.ne,r.oe)->>'dock', coalesce(r.ne,r.oe)->>'supplier', coalesce(r.ne,r.oe)->>'plate');
      INSERT INTO audit_logs(user_id,user_email,action,details) VALUES (uid, em,
        CASE WHEN r.oe IS NULL THEN 'Agendamento criado' WHEN r.ne IS NULL THEN 'Agendamento excluído' ELSE 'Agendamento alterado' END, lbl);
    END LOOP;
  ELSIF NEW.key <> 'data' AND o IS DISTINCT FROM n THEN
    INSERT INTO audit_logs(user_id,user_email,action,details) VALUES (uid, em,
      CASE NEW.key WHEN 'settings' THEN 'Configurações alteradas' WHEN 'blocks' THEN 'Bloqueios alterados'
        WHEN 'vehicles' THEN 'Veículos alterados' ELSE 'Alteração: ' || NEW.key END, NULL);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER app_state_audit AFTER INSERT OR UPDATE ON public.app_state
  FOR EACH ROW EXECUTE FUNCTION public.log_app_state_change();