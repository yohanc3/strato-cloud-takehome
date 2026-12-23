package users

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"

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

func requestUsers(t *testing.T, mux *http.ServeMux, method string, wantStatus int) string {
	t.Helper()

	req := httptest.NewRequest(method, "/api/users", nil)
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
	body := requestUsers(t, mux, http.MethodGet, http.StatusOK)

	var got []User
	if err := json.Unmarshal([]byte(body), &got); err != nil {
		t.Fatal(err)
	}
	if !slices.Equal(got, want) {
		t.Errorf("got %+v, want %+v", got, want)
	}
}

func TestGetUsersEmpty(t *testing.T) {
	mux, _ := setupUsers(t)
	if body := requestUsers(t, mux, http.MethodGet, http.StatusOK); body != "[]" {
		t.Errorf("got %q, want []", body)
	}
}

func TestPostUsersNotAllowed(t *testing.T) {
	mux, _ := setupUsers(t)
	requestUsers(t, mux, http.MethodPost, http.StatusMethodNotAllowed)
}

func TestGetUsersDatabaseError(t *testing.T) {
	mux, db := setupUsers(t)
	if err := db.Close(); err != nil {
		t.Fatal(err)
	}

	body := requestUsers(t, mux, http.MethodGet, http.StatusInternalServerError)
	if body != "Failed to load users" {
		t.Errorf("unexpected error response %q", body)
	}
}
