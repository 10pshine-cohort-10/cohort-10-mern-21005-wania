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
  time_source VARCHAR(20) NOT NULL DEFAULT 'application',
  cleanup_requested TINYINT(1) NOT NULL DEFAULT 0,
  INDEX (ip_address),
  INDEX idx_cleanup_requested (cleanup_requested)
);

CREATE TABLE IF NOT EXISTS notes (
  id INT NOT NULL AUTO_INCREMENT,
  user_id INT NOT NULL,
  title VARCHAR(255) NOT NULL,
  content LONGTEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  INDEX idx_notes_user_updated_id (user_id, updated_at, id),
  CONSTRAINT fk_notes_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
