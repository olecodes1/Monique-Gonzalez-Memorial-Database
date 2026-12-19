-- =============================================================================
-- Monique Gonzalez Memorial System
-- Migration 001 — React + Vercel support tables
-- Run after database/schema.sql.
-- =============================================================================

USE `monique_gonzalez`;

-- Server-side sessions (replaces PHP sessions)
CREATE TABLE IF NOT EXISTS `mg_sessions` (
  `session_id`   CHAR(64)   NOT NULL,           -- SHA-256 hash of the cookie token
  `user_id`      INT        NOT NULL,
  `created_at`   TIMESTAMP  NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `last_seen_at` DATETIME   NOT NULL,
  `expires_at`   DATETIME   NOT NULL,
  `ip`           VARCHAR(45)  NULL DEFAULT NULL,
  `user_agent`   VARCHAR(255) NULL DEFAULT NULL,
  PRIMARY KEY (`session_id`),
  KEY `idx_sessions_user` (`user_id`),
  KEY `idx_sessions_expires` (`expires_at`),
  CONSTRAINT `fk_sessions_user`
    FOREIGN KEY (`user_id`) REFERENCES `mg_users` (`user_id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Audit log (replaces logs/audit.log)
CREATE TABLE IF NOT EXISTS `mg_audit_log` (
  `audit_id`  BIGINT       NOT NULL AUTO_INCREMENT,
  `ts`        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `action`    VARCHAR(60)  NOT NULL,
  `user_id`   INT          NULL DEFAULT NULL,
  `username`  VARCHAR(80)  NULL DEFAULT NULL,
  `ip`        VARCHAR(45)  NULL DEFAULT NULL,
  `context`   TEXT         NULL DEFAULT NULL,    -- JSON
  PRIMARY KEY (`audit_id`),
  KEY `idx_audit_action` (`action`),
  KEY `idx_audit_ts` (`ts`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Login rate limit (5 failed attempts per 15 minutes per IP)
CREATE TABLE IF NOT EXISTS `mg_login_attempts` (
  `attempt_id`   BIGINT      NOT NULL AUTO_INCREMENT,
  `ip`           VARCHAR(45) NOT NULL,
  `username`     VARCHAR(80) NULL DEFAULT NULL,
  `attempted_at` TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`attempt_id`),
  KEY `idx_attempts_ip_time` (`ip`, `attempted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
