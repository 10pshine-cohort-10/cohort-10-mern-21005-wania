USE notes_app;

/* Add trash_token */
ALTER TABLE notes
ADD COLUMN trash_token CHAR(36) DEFAULT NULL;