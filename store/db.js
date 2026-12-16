const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");

const PRODUCTS = [
  [1, "Brass caliper", 2400, "Reads inside and outside jaws to a hundredth of an inch."],
  [2, "Oak mallet", 3600, "Dense head for chisels without mushrooming the handle."],
  [3, "Linseed oil", 1400, "A small tin for refreshing bare wood handles."],
  [4, "Steel ruler", 900, "12 inches, etched, with a cork back so it stays put."],
  [5, "Leather apron", 6800, "Waist ties and a pocket sized for a marking knife."],
  [6, "Marking knife", 2200, "Thin blade that leaves a line a chisel can find."],
  [7, "Work lamp", 4200, "Clamps to the bench and keeps the color honest."],
  [8, "Sandpaper pack", 700, "Grits 120, 180, and 220 in one sleeve."],
  [9, "Try square", 1800, "Small square for ends that need to be actually square."],
  [10, "Beeswax block", 600, "A quick coat for screws and sticking drawers."],
];

function openDb() {
  const file = process.env.SHOP_DB || path.join(__dirname, "data", "shop.sqlite");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA busy_timeout = 2000");
  db.exec(`
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      price_cents INTEGER NOT NULL,
      blurb TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      items TEXT NOT NULL,
      total_cents INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );
  `);
  const count = db.prepare("SELECT COUNT(*) AS n FROM products").get().n;
  if (count === 0) {
    const insert = db.prepare(
      "INSERT INTO products (id, name, price_cents, blurb) VALUES (?, ?, ?, ?)"
    );
    for (const product of PRODUCTS) insert.run(...product);
  }
  return db;
}

module.exports = { openDb };
