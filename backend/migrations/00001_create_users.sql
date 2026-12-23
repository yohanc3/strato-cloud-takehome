-- +goose Up
CREATE TABLE users (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    created_at TEXT NOT NULL,
    password_changed_at TEXT NOT NULL,
    last_access_at TEXT NOT NULL,
    mfa INTEGER NOT NULL CHECK (mfa IN (0, 1)),

    CHECK (password_changed_at >= created_at),
    CHECK (last_access_at >= created_at)
);

-- +goose Down
DROP TABLE users;
