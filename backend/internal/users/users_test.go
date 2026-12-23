package users

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/pressly/goose/v3"
	_ "modernc.org/sqlite"
)

var (
	testAlice = User{
		ID: 1, Name: "Alice", MFA: true,
		CreatedAt: "2023-01-01", PasswordChangedAt: "2024-02-01", LastAccessAt: "2025-03-01",
	}
	testBob = User{
		ID: 2, Name: "Bob", MFA: false,
		CreatedAt: "2022-04-10", PasswordChangedAt: "2023-05-15", LastAccessAt: "2025-06-20",
	}
)

// Returns Mux and a new, in-memory DB populated with given Users
func setupUsers(t *testing.T, users ...User) (*http.ServeMux, *sql.DB) {
	t.Helper()

	db, err := sql.Open("sqlite", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	// Each SQLite connection gets its own in-memory database.
	db.SetMaxOpenConns(1)

	if err := goose.SetDialect("sqlite3"); err != nil {
		t.Fatal(err)
	}
	if err := goose.Up(db, "../../migrations"); err != nil {
		t.Fatal(err)
	}

	// Replace demo data with only the users requested by this test.
	if _, err := db.Exec("DELETE FROM users"); err != nil {
		t.Fatal(err)
	}
	for _, u := range users {
		_, err := db.Exec(`
			INSERT INTO users (id, name, created_at, password_changed_at, last_access_at, mfa)
			VALUES (?, ?, ?, ?, ?, ?)`,
			u.ID, u.Name, u.CreatedAt, u.PasswordChangedAt, u.LastAccessAt, u.MFA)
		if err != nil {
			t.Fatal(err)
		}
	}

	mux := http.NewServeMux()
	RegisterRoutes(mux, db)
	return mux, db
}

func requestUsers(t *testing.T, mux *http.ServeMux, method, path string, wantStatus int) string {
	t.Helper()

	req := httptest.NewRequest(method, path, nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != wantStatus {
		t.Fatalf("got status %d, want %d, body %q", rec.Code, wantStatus, rec.Body.String())
	}
	if wantStatus == http.StatusOK {
		if got := rec.Header().Get("Content-Type"); got != "application/json" {
			t.Errorf("got Content-Type %q, want application/json", got)
		}
	}
	return strings.TrimSpace(rec.Body.String())
}

func TestGetUsers(t *testing.T) {
	want := []User{testAlice, testBob}
	mux, _ := setupUsers(t, want...)
	for _, tc := range []struct {
		path  string
		users []User
	}{
		{"/api/users", want},
		{"/api/users?pageSize=all", want},
		{"/api/users?pageSize=1&page=1", want[1:]},
		{"/api/users?pageSize=1&page=2", []User{}},
	} {
		body := requestUsers(t, mux, http.MethodGet, tc.path, http.StatusOK)
		var got UsersPage
		if err := json.Unmarshal([]byte(body), &got); err != nil {
			t.Fatal(err)
		}
		if got.Total != len(want) || !slices.Equal(got.Users, tc.users) {
			t.Errorf("%s: got %+v, want users %+v and total %d", tc.path, got, tc.users, len(want))
		}
	}
}

func TestFilteredPage(t *testing.T) {
	today := time.Now().UTC()
	daysAgo := func(days int) string {
		return today.AddDate(0, 0, -days).Format(time.DateOnly)
	}

	// Only the first three users qualify. The two equal names span separate pages.
	users := []User{
		{1, "Zoe", daysAgo(700), daysAgo(366), daysAgo(90), false},
		{2, "Sam", daysAgo(700), daysAgo(366), daysAgo(90), false},
		{3, "Sam", daysAgo(700), daysAgo(366), daysAgo(90), false},
		{4, "Ana", daysAgo(700), daysAgo(365), daysAgo(90), false},
		{5, "Ben", daysAgo(700), daysAgo(366), daysAgo(89), false},
		{6, "Eve", daysAgo(700), daysAgo(366), daysAgo(90), true},
	}
	mux, _ := setupUsers(t, users...)
	path := "/api/users?pageSize=1&page=1&mfa=false&inactive=true&passwordOverdue=true&sort=name&order=asc"
	body := requestUsers(t, mux, http.MethodGet, path, http.StatusOK)
	var got UsersPage
	if err := json.Unmarshal([]byte(body), &got); err != nil {
		t.Fatal(err)
	}
	if got.Total != 3 || !slices.Equal(got.Users, []User{users[2]}) {
		t.Errorf("got %+v, want only user 3 and total 3", got)
	}
}

func TestGetUsersEmpty(t *testing.T) {
	mux, _ := setupUsers(t)
	body := requestUsers(t, mux, http.MethodGet, "/api/users", http.StatusOK)
	if body != `{"users":[],"total":0}` {
		t.Errorf("unexpected empty response %q", body)
	}
}

func TestPostUsersNotAllowed(t *testing.T) {
	mux, _ := setupUsers(t)
	requestUsers(t, mux, http.MethodPost, "/api/users", http.StatusMethodNotAllowed)
}

func TestGetUsersDatabaseError(t *testing.T) {
	mux, db := setupUsers(t)
	if err := db.Close(); err != nil {
		t.Fatal(err)
	}

	body := requestUsers(t, mux, http.MethodGet, "/api/users", http.StatusInternalServerError)
	if body != "Failed to load users" {
		t.Errorf("unexpected error response %q", body)
	}
}
