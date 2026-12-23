package main

import (
	"database/sql"
	"log"

	"github.com/pressly/goose/v3"
	_ "modernc.org/sqlite"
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
}
