<p align="center">
  <img src="images/stratocloud.png" alt="StratoCloud" width="260">
</p>

# Strato Cloud Take Home

Simple React.js app that consumes the Go API and displays the table with live-computed values.

My implementation contains a simple, yet extensible, backend and frontend. I purposefully chose to lean towards extensibility & modularity, even though this is only a take-home assesment. The reason lies in the nature of security compliance systems, where they are expected to be adaptable to lots of new feature requests.

> [!NOTE]
> **AI disclosure**
>
> AI was used in the creation of this take home during some part of development, debugging & research, but architectural decision making was always 100% human-driven

## How to run

### Backend

```sh
cd backend
go run ./cmd/api
```

Note that on first startup, the server creates `backend/strato.db`. Goose applies the SQLite migrations and seeds 190 users into it. Open the users API at http://localhost:8080/api/users to verify the server is running.

### Frontend

```sh
cd frontend
npm ci
npm run dev
```

Open the dashboard at http://localhost:5173.

## Unit tests

> [!NOTE]
> Due to only adding unit tests, mocked responses in the frontend can conceal incompatibilities between the actual backend and frontend API contracts.

Run each block from the repository root after installing the frontend dependencies. Both suites run with the servers stopped.

**Backend** - Go tests use an in-memory SQLite database.

```sh
cd backend
go test ./...
```

**Frontend** - Vitest and React Testing Library use mocked API responses.

```sh
cd frontend
npm test
```

## Features

### Required

1. Fetch user records from the Go API.
2. Display account dates and MFA status.
3. Calculate days since password changes and access.

### Assignment bonuses

1. Filter users by MFA status.
2. Flag passwords older than 365 days.
3. Flag users inactive for 90+ days.
4. Test the Go handler and React dashboard.
5. Sort all seven columns in either direction, and combine MFA, password age and inactivity filters.
7. Pagination, including choosing a page size or to view all users.


## Architecture & trade-offs

### Architecture

This system consists of a Go backend with a single API `/api/users`, SQLite with a pure Go driver, and Goose (Go library) for database migration management. The frontend uses React.js + Tailwind CSS for UI styling, shadcn/ui for UI components, and TanStack Table for filtering, sorting, and pagination controls. See the system design diagram below.

![The React dashboard requests users from the Go API, which queries SQLite for a page and a total count. Goose runs migrations and seeds 190 users at startup.](images/system-design.png)

### Tradeoffs

1. **SQLite + Go driver**

For this exercise, I chose SQLite instead of an in-memory data store, and a simple Go driver, to model more closely how this system would integrate with databases.
Throughout this exercise I aimed at keeping a balance between extensibility and simplicity, since it is only a simple throaway app.

2. **Project structure and separation of concerns**

I chose to use cmd/api and internal/users as entry points and feature boundaries. I am also letting the handler own routing, SQL, and response serialization. 
No need for services, repositories or controllers at this stage, even though with the current setup, they are relatively inexpensive to add if business logic were to grow.

3. **Server-side pagination and client-side filtering**

I chose to add pagination to briefly mimick what would happen at a larger scale.
Currently, filtering & pagination occur in the backend. My initial model fetched all 200 users when filtering, and pagination would cut that to
the selected rows per page. I chose to optimize this by moving filtering to SQL, which demonstrates how a real company would handle thousands of users
in a dashboard of similar fashion.

4. **Limit & Offset for pagination**

LIMIT and OFFSET are simple enough for page navigation and displaying exact totals, but deep offsets will become progressively more expensive. 
They also introduce skipped or repeated records between pages on concurrent inserts and deletions, but I'm not concerned since insertions/deletions aren't part of the take-home.
Eventually, at a larger scale, a cursor could be a far better option.

5. **Date representation and computed values**

I chose to compute elapsed days in React, to prevent otherwise stored counts from becoming stale.
This inherently relies on the browser's clock and sacrifices exact timestamp precision. I'm okay with that trade, but if business needs needed otherwise, a different approach would be best.

6. **Versioned migrations and demo seeding**

I introduced versioned migrations for predictable database initialization. The project uses Goose, a Go library, to manage these migrations.
I deliberately added a migration that seeds the database with 200 users.

7. **Boolean MFA representation**

A boolean to keep track of MFA's state fits the baseline requirements, but it cannot represent pending enrollment, multiple authentication factors, etc.
