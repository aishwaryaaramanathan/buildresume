-- ============================================================
-- migration_v2.sql
-- Run this ONCE on an existing resume_builder database
-- to add the new features:
--   1. `category` column on skills table (tech / soft)
--   2. New `projects` table
-- Safe to run multiple times (uses IF NOT EXISTS / IF column NOT EXISTS)
-- ============================================================

USE resume_builder;

-- ------------------------------------------------------------
-- 1. Add `category` column to skills (if not already there)
-- ------------------------------------------------------------
SET @col_exists = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = 'resume_builder'
      AND TABLE_NAME   = 'skills'
      AND COLUMN_NAME  = 'category'
);

SET @sql = IF(@col_exists = 0,
    "ALTER TABLE skills ADD COLUMN category VARCHAR(10) NOT NULL DEFAULT 'tech' AFTER skill_name",
    "SELECT 'Column category already exists, skipping.' AS msg"
);

PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ------------------------------------------------------------
-- 2. Create projects table (if it doesn't exist)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS projects (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    resume_id   INT          NOT NULL,
    proj_name   VARCHAR(150),
    tech_stack  VARCHAR(255),
    date_range  VARCHAR(60),
    link        VARCHAR(255),
    description TEXT,
    sort_order  INT          DEFAULT 0,
    FOREIGN KEY (resume_id) REFERENCES resumes(id) ON DELETE CASCADE,
    INDEX idx_resume (resume_id)
);

SELECT 'Migration v2 complete.' AS status;
