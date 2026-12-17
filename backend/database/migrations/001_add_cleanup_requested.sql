USE notes_app;

ALTER TABLE login_attempt_reservations
ADD COLUMN cleanup_requested TINYINT(1) NOT NULL DEFAULT 0,
ADD INDEX idx_cleanup_requested (cleanup_requested);