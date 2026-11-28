CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  performed_by text REFERENCES public."user"(id) ON DELETE SET NULL,
  action text NOT NULL,
  resource text NOT NULL,
  record_id text,
  record_name text,
  branch text,
  status text NOT NULL DEFAULT 'normal' CHECK (status IN ('normal', 'warning', 'critical')),
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS audit_logs_created_at_idx ON public.audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS audit_logs_performed_by_idx ON public.audit_logs (performed_by);
CREATE INDEX IF NOT EXISTS audit_logs_resource_idx ON public.audit_logs (resource, record_id);

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
