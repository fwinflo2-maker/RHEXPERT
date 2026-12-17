import mysql from 'mysql2/promise'

const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  charset: 'utf8mb4',
  connectionLimit: 5,
})

export async function query(sql, params = []) {
  return (await pool.execute(sql, params))[0]
}

const schema = [
  `CREATE TABLE IF NOT EXISTS users (
    id INT PRIMARY KEY AUTO_INCREMENT,
    email VARCHAR(190) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    created_at BIGINT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash CHAR(64) PRIMARY KEY,
    user_id INT NOT NULL,
    expires_at BIGINT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS profiles (
    user_id INT PRIMARY KEY,
    data TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS cvs (
    user_id INT PRIMARY KEY,
    filename VARCHAR(255) NOT NULL,
    mime VARCHAR(120) NOT NULL,
    size INT NOT NULL,
    content MEDIUMBLOB NOT NULL,
    uploaded_at BIGINT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS admins (
    user_id INT PRIMARY KEY,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS companies (
    id INT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(190) NOT NULL,
    sector VARCHAR(190) NOT NULL,
    city VARCHAR(190) NOT NULL,
    contact_name VARCHAR(190) NOT NULL,
    phone VARCHAR(60) NOT NULL,
    email VARCHAR(190) NOT NULL,
    notes TEXT NOT NULL,
    created_at BIGINT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS offers (
    id INT PRIMARY KEY AUTO_INCREMENT,
    company_id INT NOT NULL,
    title VARCHAR(190) NOT NULL,
    city VARCHAR(190) NOT NULL,
    contract VARCHAR(60) NOT NULL,
    sector VARCHAR(190) NOT NULL,
    experience VARCHAR(60) NOT NULL,
    description TEXT NOT NULL,
    deadline VARCHAR(10) NOT NULL,
    status VARCHAR(20) NOT NULL,
    hide_company TINYINT NOT NULL,
    created_at BIGINT NOT NULL,
    FOREIGN KEY (company_id) REFERENCES companies(id)
  )`,
  `CREATE TABLE IF NOT EXISTS applications (
    id INT PRIMARY KEY AUTO_INCREMENT,
    offer_id INT NOT NULL,
    user_id INT NOT NULL,
    status VARCHAR(20) NOT NULL,
    created_at BIGINT NOT NULL,
    UNIQUE KEY one_per_offer (offer_id, user_id),
    FOREIGN KEY (offer_id) REFERENCES offers(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS analyses (
    user_id INT PRIMARY KEY,
    data TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS ai_usage (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    created_at BIGINT NOT NULL,
    INDEX (created_at)
  )`,
  `CREATE TABLE IF NOT EXISTS passports (
    user_id INT PRIMARY KEY,
    slug VARCHAR(32) NOT NULL UNIQUE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS tests (
    id INT PRIMARY KEY AUTO_INCREMENT,
    title VARCHAR(190) NOT NULL,
    duration INT NOT NULL,
    questions MEDIUMTEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS offer_tests (
    offer_id INT PRIMARY KEY,
    test_id INT NOT NULL,
    FOREIGN KEY (offer_id) REFERENCES offers(id) ON DELETE CASCADE,
    FOREIGN KEY (test_id) REFERENCES tests(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS attempts (
    application_id INT PRIMARY KEY,
    duration INT NOT NULL,
    questions MEDIUMTEXT NOT NULL,
    answers TEXT NOT NULL,
    started_at BIGINT NOT NULL,
    submitted_at BIGINT NULL,
    left_count INT NOT NULL,
    FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS employers (
    user_id INT PRIMARY KEY,
    company_id INT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS recruiters (
    user_id INT PRIMARY KEY,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS avatars (
    user_id INT PRIMARY KEY,
    mime VARCHAR(40) NOT NULL,
    content MEDIUMBLOB NOT NULL,
    updated_at BIGINT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS twofa (
    user_id INT PRIMARY KEY,
    secret VARCHAR(64) NOT NULL,
    enabled TINYINT NOT NULL DEFAULT 0,
    last_counter BIGINT NOT NULL DEFAULT 0,
    recovery TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS offer_briefs (
    offer_id INT PRIMARY KEY,
    brief TEXT NOT NULL,
    FOREIGN KEY (offer_id) REFERENCES offers(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS application_tests (
    application_id INT PRIMARY KEY,
    test_id INT NOT NULL,
    FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE,
    FOREIGN KEY (test_id) REFERENCES tests(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS dossiers (
    offer_id INT PRIMARY KEY,
    data TEXT NOT NULL,
    FOREIGN KEY (offer_id) REFERENCES offers(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS application_reasons (
    application_id INT PRIMARY KEY,
    reason TEXT NOT NULL,
    FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS consultant_usage (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    created_at BIGINT NOT NULL,
    INDEX (created_at)
  )`,
  `CREATE TABLE IF NOT EXISTS assistant_actions (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    tool VARCHAR(80) NOT NULL,
    args TEXT NOT NULL,
    created_at BIGINT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS owners (
    id TINYINT PRIMARY KEY,
    user_id INT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS invites (
    id INT PRIMARY KEY AUTO_INCREMENT,
    code_hash CHAR(64) NOT NULL UNIQUE,
    label VARCHAR(190) NOT NULL,
    expires_at BIGINT NOT NULL,
    used_by INT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS settings (
    name VARCHAR(64) PRIMARY KEY,
    value VARCHAR(190) NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS notes (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    author_id INT NULL,
    body TEXT NOT NULL,
    created_at BIGINT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE SET NULL
  )`,
  `CREATE TABLE IF NOT EXISTS interviews (
    id INT PRIMARY KEY AUTO_INCREMENT,
    application_id INT NOT NULL,
    at BIGINT NOT NULL,
    place VARCHAR(190) NOT NULL DEFAULT '',
    FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS tasks (
    id INT PRIMARY KEY AUTO_INCREMENT,
    title VARCHAR(190) NOT NULL,
    due VARCHAR(10) NOT NULL DEFAULT '',
    done TINYINT NOT NULL DEFAULT 0,
    assignee_id INT NULL,
    FOREIGN KEY (assignee_id) REFERENCES users(id) ON DELETE SET NULL
  )`,
  `CREATE TABLE IF NOT EXISTS invoices (
    id INT PRIMARY KEY AUTO_INCREMENT,
    client VARCHAR(190) NOT NULL,
    label VARCHAR(190) NOT NULL DEFAULT '',
    amount BIGINT NOT NULL,
    issued VARCHAR(10) NOT NULL,
    status VARCHAR(20) NOT NULL
  )`,
]

let ready
export function init() {
  ready ??= (async () => {
    for (const statement of schema) await query(statement)
  })().catch((e) => {
    ready = undefined
    throw e
  })
  return ready
}
