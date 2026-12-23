package users

import (
	"database/sql"
	"encoding/json"
	"log/slog"
	"net/http"
)

type User struct {
	ID                int64  `json:"id"`
	Name              string `json:"name"`
	CreatedAt         string `json:"createdAt"`
	PasswordChangedAt string `json:"passwordChangedAt"`
	LastAccessAt      string `json:"lastAccessAt"`
	MFA               bool   `json:"mfa"`
}

func RegisterRoutes(mux *http.ServeMux, db *sql.DB) {

	// Gets all the users and encodes them as a JSON array into w
	mux.HandleFunc("GET /api/users", func(w http.ResponseWriter, r *http.Request) {
		ctx := r.Context()
		rows, err := db.QueryContext(ctx, `
			SELECT id, name, created_at, password_changed_at, last_access_at, mfa
			FROM users
			ORDER BY id`)
		if err != nil {
			slog.ErrorContext(ctx, "query users", "error", err)
			http.Error(w, "Failed to load users", http.StatusInternalServerError)
			return
		}
		defer rows.Close()

		users := []User{}
		for rows.Next() {
			var u User
			if err := rows.Scan(&u.ID, &u.Name, &u.CreatedAt, &u.PasswordChangedAt, &u.LastAccessAt, &u.MFA); err != nil {
				slog.ErrorContext(ctx, "scan user", "error", err)
				http.Error(w, "Failed to load users", http.StatusInternalServerError)
				return
			}
			users = append(users, u)
		}
		if err := rows.Err(); err != nil {
			slog.ErrorContext(ctx, "iterate users", "error", err)
			http.Error(w, "Failed to load users", http.StatusInternalServerError)
			return
		}

		w.Header().Set("Content-Type", "application/json")
		if err := json.NewEncoder(w).Encode(users); err != nil {
			slog.ErrorContext(ctx, "write users response", "error", err)
		}
	})
}
