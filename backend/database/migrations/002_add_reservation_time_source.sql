USE notes_app;

ALTER TABLE login_attempt_reservations
ADD COLUMN time_source VARCHAR(20)
NOT NULL DEFAULT 'application';