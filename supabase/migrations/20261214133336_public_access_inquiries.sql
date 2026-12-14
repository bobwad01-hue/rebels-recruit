-- Access inquiries share the existing private, service-role-only commercial inbox.
ALTER TABLE public.organization_demo_requests ADD COLUMN IF NOT EXISTS inquiry_type text NOT NULL DEFAULT 'demo' CHECK (inquiry_type IN ('demo','access'));
CREATE INDEX IF NOT EXISTS organization_demo_requests_type_status_idx ON public.organization_demo_requests(inquiry_type,status,created_at DESC);
