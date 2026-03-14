-- CYBERTWIN SEED DATA (RBAC & INITIAL STATE)

-- Create Roles
CREATE TABLE IF NOT EXISTS roles (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50) UNIQUE NOT NULL
);

INSERT INTO roles (name) VALUES ('ADMIN'), ('RED_TEAM'), ('BLUE_TEAM'), ('WHITE_TEAM'), ('PURPLE_TEAM') ON CONFLICT DO NOTHING;

-- Create Users
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    hashed_password VARCHAR(255) NOT NULL,
    role_id INTEGER REFERENCES roles(id),
    email VARCHAR(100) UNIQUE NOT NULL,
    is_active BOOLEAN DEFAULT TRUE
);

-- Default Admin (Password: cyber_secure_password_123 - hashed)
-- In a real app, we'd use a proper hashing utility. For seed, we use a placeholder.
INSERT INTO users (username, hashed_password, role_id, email) 
VALUES ('admin', '$2b$12$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW', 1, 'admin@cybertwin.io')
ON CONFLICT DO NOTHING;

-- Simulation Scenarios
CREATE TABLE IF NOT EXISTS scenarios (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    tier INTEGER NOT NULL,
    description TEXT
);

INSERT INTO scenarios (name, tier, description) VALUES 
('SME Ransomware Outbreak', 1, 'A small office network under attack by commodity ransomware.'),
('Fortune 500 Supply Chain Compromise', 2, 'Advanced persistent threat targeting a global enterprise via a third-party software update.'),
('Nation-State Total War', 3, 'Full-scale cyber offensive targeting national power grids, BGP routing, and satellite communications.')
ON CONFLICT DO NOTHING;

-- Saved Layouts
CREATE TABLE IF NOT EXISTS layouts (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    name VARCHAR(100),
    config JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
