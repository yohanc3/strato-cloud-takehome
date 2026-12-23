-- +goose Up
INSERT INTO users (id, name, created_at, password_changed_at, last_access_at, mfa)
VALUES
    (1, 'Foo Bar1',  '2020-10-01', '2021-10-01', '2025-01-04', 1),
    (2, 'Foo1 Bar1', '2019-09-20', '2019-09-23', '2025-02-08', 0),
    (3, 'Foo2 Bar2', '2022-02-03', '2022-02-04', '2025-02-12', 0),
    (4, 'Foo3 Bar3', '2023-03-07', '2023-03-09', '2024-01-03', 1),
    (5, 'Foo Bar4',  '2018-04-08', '2020-04-12', '2022-10-04', 0),
    (6, 'Human1',    '2018-04-08', '2024-06-02', '2025-01-03', 1),
    (7, 'Human2',    '2018-04-08', '2022-08-22', '2025-05-03', 0),
    (8, 'Human3',    '2024-04-08', '2024-06-02', '2025-05-23', 1);

-- Pick 182 distinct name combinations and generate dates relative to the day of seeding.
WITH first_names(first_name) AS (
    VALUES ('Amina'), ('Ben'), ('Clara'), ('Diego'), ('Elena'), ('Farah'),
           ('Grace'), ('Hugo'), ('Ivy'), ('Jonah'), ('Kai'), ('Lena'),
           ('Maya'), ('Noah'), ('Priya'), ('Sam')
),
last_names(last_name) AS (
    VALUES ('Ahmed'), ('Brooks'), ('Chen'), ('Diaz'), ('Evans'), ('Garcia'),
           ('Ito'), ('Kim'), ('Lee'), ('Mensah'), ('Mwangi'), ('Patel'),
           ('Reed'), ('Silva'), ('Singh'), ('Tran')
),
-- Materialize the random offsets once so each row reuses the same timeline.
samples AS MATERIALIZED (
    SELECT first_name || ' ' || last_name AS name,
           abs(random() % 180) AS days_since_access,
           abs(random() % 540) AS days_from_change_to_access,
           1 + abs(random() % 2190) AS days_from_creation_to_change
    FROM first_names CROSS JOIN last_names
    ORDER BY random()
    LIMIT 182
)
INSERT INTO users (id, name, created_at, password_changed_at, last_access_at, mfa)
SELECT 8 + row_number() OVER (), name,
       date('now', printf('-%d days', days_since_access + days_from_change_to_access + days_from_creation_to_change)),
       date('now', printf('-%d days', days_since_access + days_from_change_to_access)),
       date('now', printf('-%d days', days_since_access)),
       abs(random() % 2)
FROM samples;

-- +goose Down
DELETE FROM users WHERE id BETWEEN 1 AND 190;
