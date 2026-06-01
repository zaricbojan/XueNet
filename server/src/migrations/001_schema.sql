-- XueNet MVP Schema — Allineato all'ER diagram
-- PostgreSQL Migration 001 (rewrite)
--
-- Strategia: drop & recreate. Cancella tutto e ricrea da zero.
-- Eseguire via: npm run migrate

-- ============================================================
-- DROP ALL (idempotente)
-- ============================================================
DROP TABLE IF EXISTS post_attachments CASCADE;
DROP TABLE IF EXISTS bookmarks         CASCADE;
DROP TABLE IF EXISTS user_labels       CASCADE;
DROP TABLE IF EXISTS labels            CASCADE;
DROP TABLE IF EXISTS subscriptions     CASCADE;
DROP TABLE IF EXISTS moderator_requests CASCADE;
DROP TABLE IF EXISTS documents         CASCADE;
DROP TABLE IF EXISTS posts             CASCADE;
DROP TABLE IF EXISTS channels          CASCADE;
DROP TABLE IF EXISTS user_roles        CASCADE;
DROP TABLE IF EXISTS roles             CASCADE;
DROP TABLE IF EXISTS users             CASCADE;
DROP TABLE IF EXISTS universities      CASCADE;

DROP TYPE  IF EXISTS moderator_status  CASCADE;

-- ============================================================
-- EXTENSIONS
-- ============================================================
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- ============================================================
-- UNIVERSITY  (PK id, name)  — come da diagram
-- ============================================================
CREATE TABLE universities (
    id   UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL UNIQUE
);

-- ============================================================
-- USERS  (id, email, password_hash, name, created_at, university_id)
-- + onboarding_complete (necessario per il flow, non in diagram)
-- ============================================================
CREATE TABLE users (
    id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email               VARCHAR(255) NOT NULL UNIQUE,
    password_hash       VARCHAR(255) NOT NULL,
    name                VARCHAR(150) NOT NULL,
    university_id       UUID REFERENCES universities(id) ON DELETE SET NULL,
    onboarding_complete BOOLEAN DEFAULT FALSE,
    created_at          TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_users_email      ON users(email);
CREATE INDEX idx_users_university ON users(university_id);

-- ============================================================
-- ROLE  (id, name)  — student / moderator / admin
-- ============================================================
CREATE TABLE roles (
    id   UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(50) NOT NULL UNIQUE
);

INSERT INTO roles (name) VALUES ('student'), ('moderator'), ('admin');

-- ============================================================
-- USER_ROLE  (user_id, role_id)  — M:N
-- ============================================================
CREATE TABLE user_roles (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, role_id)
);

CREATE INDEX idx_user_roles_user ON user_roles(user_id);
CREATE INDEX idx_user_roles_role ON user_roles(role_id);

-- ============================================================
-- MODERATOR_REQUEST  (id, user_id, status, reviewed_by, created_at)
-- ============================================================
CREATE TYPE moderator_status AS ENUM ('pending', 'approved', 'rejected');

CREATE TABLE moderator_requests (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status      moderator_status DEFAULT 'pending',
    reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_mod_req_user   ON moderator_requests(user_id);
CREATE INDEX idx_mod_req_status ON moderator_requests(status);

-- ============================================================
-- CHANNEL  (id, university_id, name, created_by)
-- ============================================================
CREATE TABLE channels (
    id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    university_id UUID NOT NULL REFERENCES universities(id) ON DELETE CASCADE,
    name          VARCHAR(150) NOT NULL,
    created_by    UUID REFERENCES users(id) ON DELETE SET NULL,
    description   TEXT,
    created_at    TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (university_id, name)
);

CREATE INDEX idx_channels_university ON channels(university_id);

-- ============================================================
-- SUBSCRIPTION  (user_id, channel_id)
-- ============================================================
CREATE TABLE subscriptions (
    user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    channel_id UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (user_id, channel_id)
);

CREATE INDEX idx_sub_user    ON subscriptions(user_id);
CREATE INDEX idx_sub_channel ON subscriptions(channel_id);

-- ============================================================
-- LABEL  (id, channel_id, name)
-- ============================================================
CREATE TABLE labels (
    id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    channel_id UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
    name       VARCHAR(100) NOT NULL,
    color      VARCHAR(20),
    UNIQUE (channel_id, name)
);

CREATE INDEX idx_labels_channel ON labels(channel_id);

-- ============================================================
-- USER_LABEL  (user_id, label_id)
-- channel_id aggiunto per coerenza con il modello (un utente
-- ha label nel contesto di un canale a cui è iscritto).
-- ============================================================
CREATE TABLE user_labels (
    user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    label_id   UUID NOT NULL REFERENCES labels(id) ON DELETE CASCADE,
    channel_id UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
    assigned_by UUID REFERENCES users(id) ON DELETE SET NULL,
    assigned_at TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (user_id, label_id)
);

CREATE INDEX idx_user_labels_user ON user_labels(user_id, channel_id);

-- ============================================================
-- POST  (id, title, content, author_id, channel_id, created_at, to_label)
-- to_label = FK Label (announcement targeted a un'etichetta)
-- ============================================================
CREATE TABLE posts (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title           VARCHAR(300) NOT NULL,
    content         TEXT,
    author_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    channel_id      UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
    to_label        UUID REFERENCES labels(id) ON DELETE SET NULL,
    is_announcement BOOLEAN DEFAULT FALSE,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_posts_channel ON posts(channel_id);
CREATE INDEX idx_posts_author  ON posts(author_id);
CREATE INDEX idx_posts_created ON posts(created_at DESC);

-- Full-text search su title + content
CREATE INDEX idx_posts_search ON posts USING GIN (
    to_tsvector('english', coalesce(title, '') || ' ' || coalesce(content, ''))
);

-- ============================================================
-- DOCUMENT  (id, title, content, file_url, file_type, category, author_id, channel_id)
-- Sono i file allegati: ppt, jpg, pdf, ecc.
-- ============================================================
CREATE TABLE documents (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title       VARCHAR(300),
    content     TEXT,
    file_url    TEXT NOT NULL,
    file_type   VARCHAR(50) NOT NULL,     -- 'application/pdf', 'image/jpeg', 'application/vnd.ms-powerpoint', ...
    category    VARCHAR(100),
    author_id   UUID REFERENCES users(id) ON DELETE SET NULL,
    channel_id  UUID REFERENCES channels(id) ON DELETE CASCADE,
    cloudinary_public_id VARCHAR(255),
    created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_documents_channel ON documents(channel_id);
CREATE INDEX idx_documents_author  ON documents(author_id);

-- ============================================================
-- POST_ATTACHMENT  (post_id, document_id)  — M:N
-- ============================================================
CREATE TABLE post_attachments (
    post_id     UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    PRIMARY KEY (post_id, document_id)
);

CREATE INDEX idx_post_attach_post ON post_attachments(post_id);
CREATE INDEX idx_post_attach_doc  ON post_attachments(document_id);

-- ============================================================
-- BOOKMARK  (user_id, document_id, created_at)
-- Da diagram: bookmark su Document. Aggiungiamo anche post_id
-- opzionale per supportare bookmark di post nudi (necessario per il
-- pulsante "Salva" del feed).
-- ============================================================
CREATE TABLE bookmarks (
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    document_id UUID REFERENCES documents(id) ON DELETE CASCADE,
    post_id     UUID REFERENCES posts(id) ON DELETE CASCADE,
    created_at  TIMESTAMPTZ DEFAULT NOW(),
    CHECK ( (document_id IS NOT NULL)::int + (post_id IS NOT NULL)::int = 1 )
);

CREATE UNIQUE INDEX uniq_bookmark_user_doc  ON bookmarks(user_id, document_id) WHERE document_id IS NOT NULL;
CREATE UNIQUE INDEX uniq_bookmark_user_post ON bookmarks(user_id, post_id)     WHERE post_id     IS NOT NULL;
CREATE INDEX idx_bookmarks_user ON bookmarks(user_id);

-- ============================================================
-- SEED: università di base
-- ============================================================
INSERT INTO universities (name) VALUES
    ('Tsinghua University'),
    ('Peking University'),
    ('Fudan University'),
    ('Shanghai Jiao Tong University'),
    ('Tongji University'),
    ('Zhejiang University'),
    ('Nanjing University'),
    ('Wuhan University'),
    ('Sun Yat-sen University'),
    ('Harbin Institute of Technology'),
    ('Xi''an Jiaotong University');
