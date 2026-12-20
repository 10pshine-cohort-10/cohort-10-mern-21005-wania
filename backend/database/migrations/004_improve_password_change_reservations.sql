USE notes_app;

ALTER TABLE password_change_attempt_reservations
ADD COLUMN credential_version INT NOT NULL DEFAULT 0,
ADD COLUMN status ENUM('pending', 'failed') NOT NULL DEFAULT 'pending',
ADD COLUMN failed_at BIGINT DEFAULT NULL;

UPDATE password_change_attempt_reservations AS r
JOIN users AS u ON u.id = r.user_id
SET r.credential_version = u.token_version;

UPDATE notes
SET trash_token = UUID()
WHERE deleted = TRUE
AND trash_token IS NULL;