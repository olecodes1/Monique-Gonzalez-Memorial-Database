-- =============================================================================
-- Monique Gonzalez Memorial System
-- Database Schema — monique_gonzalez
-- Version: 1.0 | November 2026
-- =============================================================================

CREATE DATABASE IF NOT EXISTS `monique_gonzalez`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `monique_gonzalez`;

-- -----------------------------------------------------------------------------
-- 1. mg_conferences
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `mg_conferences` (
  `conference_id`       INT            NOT NULL AUTO_INCREMENT,
  `conference_name`     VARCHAR(255)   NOT NULL,
  `conference_president` VARCHAR(255)  NULL DEFAULT NULL,
  `conference_director` VARCHAR(255)   NULL DEFAULT NULL,
  `region`              VARCHAR(100)   NULL DEFAULT NULL,
  `country`             VARCHAR(100)   NULL DEFAULT NULL,
  `created_at`          TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`conference_id`),
  UNIQUE KEY `uq_conference_name` (`conference_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 2. mg_members
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `mg_members` (
  `member_id`             INT            NOT NULL AUTO_INCREMENT,
  `member_no`             VARCHAR(30)    NULL DEFAULT NULL,
  `conference_id`         INT            NULL DEFAULT NULL,
  `church_name`           VARCHAR(255)   NULL DEFAULT NULL,
  `area_name`             VARCHAR(255)   NULL DEFAULT NULL,
  `name`                  VARCHAR(120)   NOT NULL,
  `surname_name`          VARCHAR(120)   NOT NULL,
  `preferred_name`        VARCHAR(120)   NULL DEFAULT NULL,
  `gender`                ENUM('M','F','Other') NULL DEFAULT NULL,
  `dob`                   DATE           NULL DEFAULT NULL,
  `contact`               VARCHAR(30)    NULL DEFAULT NULL,
  `email`                 VARCHAR(255)   NULL DEFAULT NULL,
  `component`             ENUM('MB','AS','Y','YA') NULL DEFAULT NULL,
  `joined_ypd`            ENUM('Yes','No') NULL DEFAULT NULL,
  `full_member_of_church` ENUM('Yes','No') NULL DEFAULT NULL,
  `robbed`                ENUM('Yes','No') NOT NULL DEFAULT 'No',
  `year_robbed`           INT            NULL DEFAULT NULL,
  `current_status`        ENUM('Active','Inactive','Deceased','Unknown') NOT NULL DEFAULT 'Active',
  `profile_photo_path`    VARCHAR(255)   NULL DEFAULT NULL,
  `notes`                 TEXT           NULL DEFAULT NULL,
  `created_at`            TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`            DATETIME       NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  `deleted_at`            DATETIME       NULL DEFAULT NULL,
  PRIMARY KEY (`member_id`),
  KEY `idx_conference_id` (`conference_id`),
  KEY `idx_current_status` (`current_status`),
  KEY `idx_surname` (`surname_name`),
  KEY `idx_deleted_at` (`deleted_at`),
  CONSTRAINT `fk_members_conference`
    FOREIGN KEY (`conference_id`) REFERENCES `mg_conferences` (`conference_id`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 3. mg_deceased_details
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `mg_deceased_details` (
  `detail_id`            INT            NOT NULL AUTO_INCREMENT,
  `member_id`            INT            NOT NULL,
  `date_of_passing`      DATE           NOT NULL,
  `place_of_passing`     VARCHAR(255)   NULL DEFAULT NULL,
  `cause_of_passing`     VARCHAR(255)   NULL DEFAULT NULL,
  `date_of_funeral`      DATE           NULL DEFAULT NULL,
  `place_of_funeral`     VARCHAR(255)   NULL DEFAULT NULL,
  `officiating_minister` VARCHAR(255)   NULL DEFAULT NULL,
  `age_at_passing`       INT            NULL DEFAULT NULL,
  `years_in_ypd`         INT            NULL DEFAULT NULL,
  `roles_held`           TEXT           NULL DEFAULT NULL,
  `achievements`         TEXT           NULL DEFAULT NULL,
  `tribute_summary`      TEXT           NULL DEFAULT NULL,
  `memorial_year`        INT            NULL DEFAULT NULL,
  `included_in_service`  ENUM('Yes','No','Pending') NOT NULL DEFAULT 'Pending',
  `created_at`           TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`           DATETIME       NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`detail_id`),
  UNIQUE KEY `uq_member_id` (`member_id`),
  KEY `idx_memorial_year` (`memorial_year`),
  KEY `idx_included` (`included_in_service`),
  CONSTRAINT `fk_deceased_member`
    FOREIGN KEY (`member_id`) REFERENCES `mg_members` (`member_id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 4. mg_users
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `mg_users` (
  `user_id`               INT            NOT NULL AUTO_INCREMENT,
  `username`              VARCHAR(80)    NOT NULL,
  `password_hash`         VARCHAR(255)   NOT NULL,
  `role`                  ENUM('superadmin','conference_admin','viewer') NOT NULL DEFAULT 'viewer',
  `conference_id`         INT            NULL DEFAULT NULL,
  `full_name`             VARCHAR(255)   NULL DEFAULT NULL,
  `email`                 VARCHAR(255)   NULL DEFAULT NULL,
  `must_change_password`  TINYINT(1)     NOT NULL DEFAULT 1,
  `last_login_at`         DATETIME       NULL DEFAULT NULL,
  `created_at`            TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`),
  UNIQUE KEY `uq_username` (`username`),
  KEY `idx_role` (`role`),
  CONSTRAINT `fk_users_conference`
    FOREIGN KEY (`conference_id`) REFERENCES `mg_conferences` (`conference_id`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 5. mg_tributes
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `mg_tributes` (
  `tribute_id`              INT            NOT NULL AUTO_INCREMENT,
  `member_id`               INT            NOT NULL,
  `submitted_by_name`       VARCHAR(255)   NOT NULL,
  `submitted_by_church`     VARCHAR(255)   NULL DEFAULT NULL,
  `submitted_by_conference` VARCHAR(255)   NULL DEFAULT NULL,
  `relationship`            VARCHAR(120)   NULL DEFAULT NULL,
  `tribute_text`            TEXT           NOT NULL,
  `is_approved`             TINYINT(1)     NOT NULL DEFAULT 0,
  `created_at`              TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `deleted_at`              DATETIME       NULL DEFAULT NULL,
  PRIMARY KEY (`tribute_id`),
  KEY `idx_member_id` (`member_id`),
  KEY `idx_is_approved` (`is_approved`),
  KEY `idx_deleted_at` (`deleted_at`),
  CONSTRAINT `fk_tributes_member`
    FOREIGN KEY (`member_id`) REFERENCES `mg_members` (`member_id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 6. mg_media
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `mg_media` (
  `media_id`         INT            NOT NULL AUTO_INCREMENT,
  `member_id`        INT            NOT NULL,
  `title`            VARCHAR(255)   NOT NULL,
  `media_type`       ENUM('image','video') NOT NULL,
  `category`         VARCHAR(120)   NULL DEFAULT NULL,
  `caption`          TEXT           NULL DEFAULT NULL,
  `file_path`        VARCHAR(255)   NOT NULL,
  `file_size_bytes`  INT            NULL DEFAULT NULL,
  `taken_date`       DATE           NULL DEFAULT NULL,
  `uploaded_by`      INT            NULL DEFAULT NULL,
  `uploaded_at`      TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `deleted_at`       DATETIME       NULL DEFAULT NULL,
  PRIMARY KEY (`media_id`),
  KEY `idx_member_id` (`member_id`),
  KEY `idx_media_type` (`media_type`),
  KEY `idx_deleted_at` (`deleted_at`),
  CONSTRAINT `fk_media_member`
    FOREIGN KEY (`member_id`) REFERENCES `mg_members` (`member_id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_media_user`
    FOREIGN KEY (`uploaded_by`) REFERENCES `mg_users` (`user_id`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 7. mg_documents
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `mg_documents` (
  `document_id`      INT            NOT NULL AUTO_INCREMENT,
  `member_id`        INT            NOT NULL,
  `document_type`    ENUM('funeral_programme','order_of_service','obituary','tribute_booklet','other') NOT NULL,
  `title`            VARCHAR(255)   NOT NULL,
  `description`      TEXT           NULL DEFAULT NULL,
  `file_path`        VARCHAR(255)   NOT NULL,
  `file_size_bytes`  INT            NULL DEFAULT NULL,
  `uploaded_by`      INT            NULL DEFAULT NULL,
  `uploaded_at`      TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `deleted_at`       DATETIME       NULL DEFAULT NULL,
  PRIMARY KEY (`document_id`),
  KEY `idx_member_id` (`member_id`),
  KEY `idx_document_type` (`document_type`),
  KEY `idx_deleted_at` (`deleted_at`),
  CONSTRAINT `fk_documents_member`
    FOREIGN KEY (`member_id`) REFERENCES `mg_members` (`member_id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_documents_user`
    FOREIGN KEY (`uploaded_by`) REFERENCES `mg_users` (`user_id`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 8. mg_deleted_items
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `mg_deleted_items` (
  `deleted_id`     INT            NOT NULL AUTO_INCREMENT,
  `entity_table`   VARCHAR(80)    NOT NULL,
  `entity_id`      INT            NOT NULL,
  `source_path`    VARCHAR(255)   NULL DEFAULT NULL,
  `data_json`      LONGTEXT       NOT NULL,
  `deleted_by`     INT            NULL DEFAULT NULL,
  `deleted_at`     TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `restored_at`    DATETIME       NULL DEFAULT NULL,
  PRIMARY KEY (`deleted_id`),
  KEY `idx_entity_table` (`entity_table`),
  KEY `idx_entity_id` (`entity_id`),
  KEY `idx_restored_at` (`restored_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- SEED DATA
-- =============================================================================

-- Superadmin user (password: Admin@2026 — must change on first login)
INSERT INTO `mg_users` (`username`, `password_hash`, `role`, `full_name`, `email`, `must_change_password`)
VALUES (
  'superadmin',
  '$2b$12$9uS7v2uOcsnk6j6ElUwB4u2hdokwKL19L6kH3TLBpfounwkMiLbo2',
  'superadmin',
  'System Administrator',
  'admin@19edypd.org',
  1
);
-- Hash above is a real bcrypt hash of Admin@2026 (verifies with bcryptjs too).

-- 19th Episcopal District Conferences (South Africa)
INSERT INTO `mg_conferences` (`conference_name`, `region`, `country`) VALUES
  ('Cape Annual Conference',          'Western Cape',     'South Africa'),
  ('Eastern Cape Annual Conference',  'Eastern Cape',     'South Africa'),
  ('Free State Annual Conference',    'Free State',       'South Africa'),
  ('Gauteng Annual Conference',       'Gauteng',          'South Africa'),
  ('KwaZulu-Natal Annual Conference', 'KwaZulu-Natal',    'South Africa'),
  ('Limpopo Annual Conference',       'Limpopo',          'South Africa'),
  ('Mpumalanga Annual Conference',    'Mpumalanga',       'South Africa'),
  ('North West Annual Conference',    'North West',       'South Africa'),
  ('Northern Cape Annual Conference', 'Northern Cape',    'South Africa'),
  ('Lesotho Annual Conference',       'Lesotho',          'Lesotho'),
  ('Namibia Annual Conference',       'Namibia',          'Namibia'),
  ('eSwatini Annual Conference',      'eSwatini',         'eSwatini');
