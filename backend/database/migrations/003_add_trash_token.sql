USE notes_app;

ALTER TABLE notes
ADD COLUMN trash_token CHAR(36) DEFAULT NULL;

UPDATE notes
SET trash_token = UUID()
WHERE deleted = TRUE
AND trash_token IS NULL;
