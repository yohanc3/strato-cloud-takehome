package users

import (
	"database/sql"
	"encoding/json"
	"log/slog"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
)

type User struct {
	ID                int64  `json:"id"`
	Name              string `json:"name"`
	CreatedAt         string `json:"createdAt"`
	PasswordChangedAt string `json:"passwordChangedAt"`
	LastAccessAt      string `json:"lastAccessAt"`
	MFA               bool   `json:"mfa"`
}

type UsersPage struct {
	Users []User `json:"users"`
	Total int    `json:"total"`
}

// SQL parameters bind values, so map public sort keys to trusted column names.
var sortColumns = map[string]string{
	"":                  "id",
	"id":                "id",
	"name":              "name COLLATE NOCASE",
	"createdAt":         "created_at",
	"passwordChangedAt": "password_changed_at",
	"lastAccessAt":      "last_access_at",
	"mfa":               "mfa",
	"passwordAge":       "password_changed_at",
	"accessAge":         "last_access_at",
}

func orderBy(key, direction string) string {
	column, ok := sortColumns[key]
	if !ok || (direction != "" && direction != "asc" && direction != "desc") {
		return ""
	}

	// Older dates have larger day counts, so age sorting reverses date sorting.
	desc := direction == "desc"
	if key == "passwordAge" || key == "accessAge" {
		desc = !desc
	}
	if desc {
		column += " DESC"
	}

	// Equal names, dates or MFA values need a stable order across pages.
	if key != "" && key != "id" {
		column += ", id"
	}
	return column
}

// Build the filters once so the page and its total always use the same criteria.
func userFilters(query url.Values, today time.Time) (string, []any) {
	var conditions []string
	var args []any

	// An omitted MFA filter includes both enabled and disabled accounts.
	if query.Has("mfa") {
		conditions = append(conditions, "mfa = ?")
		args = append(args, query.Get("mfa") == "true")
	}

	// ISO dates sort chronologically. Compare the stored dates directly to UTC cutoffs.
	if query.Get("inactive") == "true" {
		conditions = append(conditions, "last_access_at <= ?")
		args = append(args, today.AddDate(0, 0, -90).Format(time.DateOnly))
	}
	if query.Get("passwordOverdue") == "true" {
		conditions = append(conditions, "password_changed_at < ?")
		args = append(args, today.AddDate(0, 0, -365).Format(time.DateOnly))
	}

	if len(conditions) == 0 {
		return "", nil
	}
	return " WHERE " + strings.Join(conditions, " AND "), args
}

func RegisterRoutes(mux *http.ServeMux, db *sql.DB) {
	mux.HandleFunc("GET /api/users", func(w http.ResponseWriter, r *http.Request) {
		ctx := r.Context()
		query := r.URL.Query()

		// Page numbers start at zero. SQLite uses LIMIT -1 for the unpaged list.
		page, size := int64(0), int64(-1)
		if raw := query.Get("pageSize"); raw != "" && raw != "all" {
			var err error
			size, err = strconv.ParseInt(raw, 10, 32)
			if err != nil || size < 1 || size > 100 {
				http.Error(w, "Invalid page size", http.StatusBadRequest)
				return
			}
			if query.Has("page") {
				page, err = strconv.ParseInt(query.Get("page"), 10, 32)
				if err != nil || page < 0 {
					http.Error(w, "Invalid page", http.StatusBadRequest)
					return
				}
			}
		}

		// Reject unknown sort keys and malformed filters before querying SQLite.
		order := orderBy(query.Get("sort"), query.Get("order"))
		if order == "" {
			http.Error(w, "Invalid sort", http.StatusBadRequest)
			return
		}
		for _, key := range []string{"mfa", "inactive", "passwordOverdue"} {
			if value := query.Get(key); query.Has(key) && value != "true" && value != "false" {
				http.Error(w, "Invalid filter: "+key, http.StatusBadRequest)
				return
			}
		}

		// Filter and sort the entire result before skipping rows for earlier pages.
		where, args := userFilters(query, time.Now().UTC())
		const fields = "SELECT id, name, created_at, password_changed_at, last_access_at, mfa FROM users"
		statement := fields + where + " ORDER BY " + order + " LIMIT ? OFFSET ?"
		rows, err := db.QueryContext(ctx, statement, append(args, size, page*size)...)
		if err != nil {
			slog.ErrorContext(ctx, "query users", "error", err)
			http.Error(w, "Failed to load users", http.StatusInternalServerError)
			return
		}
		defer rows.Close()

		// Return an empty array when no users match.
		response := UsersPage{Users: []User{}}
		for rows.Next() {
			var u User
			if err := rows.Scan(&u.ID, &u.Name, &u.CreatedAt, &u.PasswordChangedAt, &u.LastAccessAt, &u.MFA); err != nil {
				slog.ErrorContext(ctx, "scan user", "error", err)
				http.Error(w, "Failed to load users", http.StatusInternalServerError)
				return
			}

			response.Users = append(response.Users, u)
		}
		if err := rows.Err(); err != nil {
			slog.ErrorContext(ctx, "iterate users", "error", err)
			http.Error(w, "Failed to load users", http.StatusInternalServerError)
			return
		}

		// Count all matches without LIMIT or OFFSET, even when this page is empty.
		if err := db.QueryRowContext(ctx, "SELECT COUNT(*) FROM users"+where, args...).Scan(&response.Total); err != nil {
			slog.ErrorContext(ctx, "count users", "error", err)
			http.Error(w, "Failed to load users", http.StatusInternalServerError)
			return
		}

		w.Header().Set("Content-Type", "application/json")
		if err := json.NewEncoder(w).Encode(response); err != nil {
			slog.ErrorContext(ctx, "write users response", "error", err)
		}
	})
}
