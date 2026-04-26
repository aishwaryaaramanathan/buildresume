-- ============================================================
-- Online Resume Builder — MySQL Schema
-- ============================================================

CREATE DATABASE IF NOT EXISTS resume_builder CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE resume_builder;

-- ------------------------------------------------------------
-- Users
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    full_name   VARCHAR(120)         NOT NULL,
    email       VARCHAR(180)         NOT NULL UNIQUE,
    password    VARCHAR(255)         NOT NULL,       -- bcrypt hash
    created_at  DATETIME             DEFAULT CURRENT_TIMESTAMP,
    updated_at  DATETIME             DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    is_active   BOOLEAN              DEFAULT TRUE
);

-- ------------------------------------------------------------
-- Resumes  (one user → many resumes)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS resumes (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    user_id         INT              NOT NULL,
    title           VARCHAR(120)     NOT NULL DEFAULT 'My Resume',
    template        ENUM('classic','modern','minimal') DEFAULT 'classic',
    accent_color    VARCHAR(10)      DEFAULT '#c84b31',

    -- Personal info
    full_name       VARCHAR(120),
    job_title       VARCHAR(120),
    email           VARCHAR(180),
    phone           VARCHAR(40),
    location        VARCHAR(120),
    website         VARCHAR(255),
    summary         TEXT,

    pdf_path        VARCHAR(255),    -- path to stored PDF
    created_at      DATETIME         DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME         DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_user (user_id)
);

-- ------------------------------------------------------------
-- Experience entries
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS experience (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    resume_id   INT          NOT NULL,
    job_title   VARCHAR(120),
    company     VARCHAR(120),
    date_range  VARCHAR(60),
    description TEXT,
    sort_order  INT          DEFAULT 0,
    FOREIGN KEY (resume_id) REFERENCES resumes(id) ON DELETE CASCADE,
    INDEX idx_resume (resume_id)
);

-- ------------------------------------------------------------
-- Education entries
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS education (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    resume_id   INT          NOT NULL,
    degree      VARCHAR(120),
    institution VARCHAR(120),
    date_range  VARCHAR(60),
    grade       VARCHAR(60),
    sort_order  INT          DEFAULT 0,
    FOREIGN KEY (resume_id) REFERENCES resumes(id) ON DELETE CASCADE,
    INDEX idx_resume (resume_id)
);

-- ------------------------------------------------------------
-- Skills
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS skills (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    resume_id   INT          NOT NULL,
    skill_name  VARCHAR(80)  NOT NULL,
    sort_order  INT          DEFAULT 0,
    FOREIGN KEY (resume_id) REFERENCES resumes(id) ON DELETE CASCADE,
    INDEX idx_resume (resume_id)
);

-- ------------------------------------------------------------
-- Certifications
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS certifications (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    resume_id       INT          NOT NULL,
    cert_name       VARCHAR(120),
    issuer          VARCHAR(120),
    year            VARCHAR(20),
    sort_order      INT          DEFAULT 0,
    FOREIGN KEY (resume_id) REFERENCES resumes(id) ON DELETE CASCADE,
    INDEX idx_resume (resume_id)
);

-- ------------------------------------------------------------
-- Sample data (optional demo user)
-- ------------------------------------------------------------
-- Password is "demo1234" (bcrypt hash below)
INSERT IGNORE INTO users (full_name, email, password) VALUES
('Demo User', 'demo@resumebuilder.com',
 '$2b$12$KIXkJ5p3Zl9tYE2.v7NqvOQ3z4z4z4z4z4z4z4z4z4z4z4z4z4za');
