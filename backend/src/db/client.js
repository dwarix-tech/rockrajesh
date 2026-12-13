import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function openDatabase(dbPath) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS branches (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      badge TEXT,
      address TEXT NOT NULL,
      phone TEXT NOT NULL,
      timings TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uid TEXT NOT NULL UNIQUE,
      role TEXT NOT NULL CHECK (role IN ('student', 'parent', 'master', 'branch', 'admin')),
      name TEXT NOT NULL,
      email TEXT,
      phone TEXT,
      branch_id TEXT REFERENCES branches(id),
      course TEXT,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ref_no TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      dob TEXT NOT NULL,
      gender TEXT,
      parent_name TEXT NOT NULL,
      relation TEXT,
      mobile TEXT NOT NULL,
      alt_mobile TEXT,
      email TEXT,
      address TEXT NOT NULL,
      branch_id TEXT NOT NULL REFERENCES branches(id),
      course TEXT NOT NULL,
      notes TEXT,
      photo_url TEXT,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'enrolled', 'rejected')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS enquiries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      branch TEXT,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'resolved')),
      created_at TEXT NOT NULL
    );
  `);

  return db;
}
