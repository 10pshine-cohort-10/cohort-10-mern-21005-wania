
CREATE TABLE IF NOT EXISTS users (
  id INT NOT NULL AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(255) NOT NULL,
  password VARCHAR(255) NOT NULL,
  created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS login_attempts (
  ip_address VARCHAR(45) PRIMARY KEY,
  failed_attempts INT DEFAULT 0,
  first_attempt_at BIGINT NOT NULL,
  blocked_until BIGINT DEFAULT NULL
);

CREATE TABLE IF NOT EXISTS login_attempt_reservations (
  reservation_id CHAR(36) PRIMARY KEY,
  ip_address VARCHAR(45) NOT NULL,
  expires_at BIGINT NOT NULL,
  status ENUM('pending', 'verified', 'failed', 'success', 'expired')
    NOT NULL DEFAULT 'expired',
  window_started_at BIGINT NOT NULL DEFAULT 0,
  counted_as_failure BOOLEAN NOT NULL DEFAULT FALSE,
  settled_at BIGINT DEFAULT NULL,
  INDEX (ip_address),
  INDEX idx_reservation_status_expiry (status, expires_at)
);

CREATE TABLE IF NOT EXISTS notes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  title VARCHAR(255) NOT NULL,
  content LONGTEXT NOT NULL,
  tag VARCHAR(100) DEFAULT 'Personal',
  color VARCHAR(50) DEFAULT 'white',
  paper_style VARCHAR(50) DEFAULT 'Plain',
  favourite BOOLEAN DEFAULT FALSE,
  pinned BOOLEAN DEFAULT FALSE,
  deleted BOOLEAN DEFAULT FALSE,
  trash_token CHAR(36) DEFAULT NULL,
  delete_request_id VARCHAR(36) COLLATE utf8mb4_bin DEFAULT NULL,
  created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_notes_user_updated_id (user_id, updated_at, id),
  CONSTRAINT fk_notes_user FOREIGN KEY (user_id)
    REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS note_delete_requests (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  note_id INT NOT NULL,
  request_id VARCHAR(36) COLLATE utf8mb4_bin NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_delete_request (user_id, note_id, request_id),
  CONSTRAINT fk_delete_request_user FOREIGN KEY (user_id)
    REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_delete_request_note FOREIGN KEY (note_id)
    REFERENCES notes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
