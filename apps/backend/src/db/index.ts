import { Database } from 'bun:sqlite'
import { CREATE_TABLES } from './schema'

let db: Database | null = null

export function getDb(): Database {
  if (!db) {
    db = new Database('kalshi.db')
    db.run('PRAGMA journal_mode=WAL')
    db.run('PRAGMA foreign_keys=ON')
    db.run(CREATE_TABLES)
  }
  return db
}

export function closeDb() {
  if (db) {
    db.close()
    db = null
  }
}
