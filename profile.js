/* מרח סח 214295677
נגם שלאעטה 325219012
עלי סבע 323087171 */

import express from "express";
import path from "path";
import fs from "fs";
import sqlite3 from "sqlite3";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

app.use(express.static(path.join(__dirname, "public")));

const DB_PATH = path.join(__dirname, "private", "profiles.db");
const db = new sqlite3.Database(DB_PATH, (err) => {
  if (err) console.error("DB OPEN ERROR:", err.message);
  else console.log("DB connected");
});

function listProfileIds() {
  const publicDir = path.join(__dirname, "public");
  const entries = fs.readdirSync(publicDir, { withFileTypes: true });
  return entries.filter((e) => e.isDirectory()).map((e) => e.name);
}

function dbGet(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row)));
  });
}

function dbAll(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows)));
  });
}

async function tableExists(tableName) {
  const row = await dbGet(
    "SELECT name FROM sqlite_master WHERE type='table' AND name = ?;",
    [tableName]
  );
  return !!row;
}

async function getColumns(tableName) {
  const cols = await dbAll(`PRAGMA table_info(${tableName});`);
  return cols.map((c) => c.name);
}

function pickFirstExisting(cols, candidates) {
  for (const c of candidates) {
    if (cols.includes(c)) return c;
  }
  return null;
}

// --- data loaders ---
async function getAnimalById(id) {
  return dbGet("SELECT * FROM animals WHERE animal_name = ?", [id]);
}

async function getTraitsById(id) {
  const traitsTable = (await tableExists("traits_animal"))
    ? "traits_animal"
    : (await tableExists("animal_traits"))
      ? "animal_traits"
      : null;

  if (!traitsTable) return [];

  const cols = await getColumns(traitsTable);

  const fkCol = pickFirstExisting(cols, ["animal_name", "animal_id", "name", "profile", "animal"]);
  if (!fkCol) return [];

  const orderCol = pickFirstExisting(cols, ["id", "trait_id", "rowid"]);
  const orderSql = orderCol ? ` ORDER BY ${orderCol} ASC` : "";

  return dbAll(`SELECT * FROM ${traitsTable} WHERE ${fkCol} = ?${orderSql}`, [id]);
}

async function getReviewsById(id) {
  if (!(await tableExists("reviews"))) return [];

  const cols = await getColumns("reviews");
  const fkCol = pickFirstExisting(cols, ["animal_name", "animal_id", "name", "profile", "animal"]);
  if (!fkCol) return [];

  const orderCol = pickFirstExisting(cols, ["id", "review_id", "rowid"]);
  const orderSql = orderCol ? ` ORDER BY ${orderCol} ASC` : "";

  return dbAll(`SELECT * FROM reviews WHERE ${fkCol} = ?${orderSql}`, [id]);
}

// --- routes ---
app.get("/profile", async (req, res) => {
  const id = req.query.id;
  if (!id) return res.status(400).send("Missing id parameter");

  const allProfiles = listProfileIds();
  const otherProfiles = allProfiles.filter((p) => p !== id);

  try {
    const animal = await getAnimalById(id);
    const traits = await getTraitsById(id);
    const reviews = await getReviewsById(id);

    if (!animal) {
      return res
        .status(404)
        .send(`Profile not found in DB: animals.animal_name='${id}'`);
    }

    res.render(
      "profile",
      { pageTitle: "My Profile", id, animal, traits, reviews, otherProfiles },
      (err, html) => {
        if (err) {
          console.error("EJS ERROR:", err);
          return res.status(500).send("EJS ERROR: " + err.message);
        }
        res.send(html);
      }
    );
  } catch (e) {
    console.error("PROFILE ERROR:", e);
    res.status(500).send("PROFILE ERROR: " + e.message);
  }
});

app.listen(PORT, () => {
  console.log(`Server running: http://localhost:${PORT}/profile?id=mickey`);
});
