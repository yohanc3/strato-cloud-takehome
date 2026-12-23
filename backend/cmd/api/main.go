package main

import (
	"database/sql"
	"log"
	"net/http"

	"github.com/pressly/goose/v3"
	_ "modernc.org/sqlite"

	"github.com/yohanc3/strato-cloud-takehome/backend/internal/users"
)

func main() {
	db, err := sql.Open("sqlite", "strato.db")
	if err != nil {
		log.Fatal("open database: ", err)
	}
	defer db.Close()

	// Start db migration tool (goose) and run migrations, if any.
	if err := goose.SetDialect("sqlite3"); err != nil {
		log.Fatal("set migration dialect: ", err)
	}
	if err := goose.Up(db, "migrations"); err != nil {
		log.Fatal("apply migrations: ", err)
	}

	mux := http.NewServeMux()
	users.RegisterRoutes(mux, db)

	log.Println("Listening on http://localhost:8080")
	if err := http.ListenAndServe(":8080", mux); err != nil {
		log.Fatal("api server stopped: ", err)
	}
}
