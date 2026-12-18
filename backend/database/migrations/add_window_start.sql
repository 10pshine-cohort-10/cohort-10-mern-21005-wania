ALTER TABLE login_attempt_reservations
ADD COLUMN window_start BIGINT NOT NULL DEFAULT 0;