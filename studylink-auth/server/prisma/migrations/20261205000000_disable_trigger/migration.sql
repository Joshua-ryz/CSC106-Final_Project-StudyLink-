-- Disable the trigger that creates duplicate notifications
-- The Express backend (sessions.ts) is now the sole source of notifications

ALTER TABLE public.tutoring_requests DISABLE TRIGGER trg_request_notify;