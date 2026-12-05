/**
 * Server storage for the PoC: one JSON file plus a folder for the original files members chose to share.
 * Default location ui/.data/ (git-ignored); set VIGILOOP_DATA_DIR to move it. Writes are atomic
 * (temp file + rename). Fine for one server process; a real service would use a database.
 *
 * Only minimized report fields are stored (see SourceReport) — never message text.
 */
import fs from "node:fs";
import path from "node:path";
import type { ScamEntry, SourceReport } from "@/lib/keyInfo";

const DIR = process.env.VIGILOOP_DATA_DIR || path.join(process.cwd(), ".data");
const DB_FILE = path.join(DIR, "vigiloop.json");
const FILES = path.join(DIR, "files");

export interface Db {
  version: 1;
  reports: SourceReport[];
  /** Negative samples: key id -> analyst decision. Positive samples are in lib/reference. */
  scam_db: Record<string, ScamEntry>;
}

export function readDb(): Db {
  try {
    const db = JSON.parse(fs.readFileSync(DB_FILE, "utf8")) as Db;
    return db.version === 1 ? db : { version: 1, reports: [], scam_db: {} };
  } catch {
    return { version: 1, reports: [], scam_db: {} };
  }
}

export function writeDb(db: Db) {
  fs.mkdirSync(DIR, { recursive: true });
  const tmp = `${DB_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DB_FILE);
}

/** Report ids are generated here (rep_ + hex), so they are safe as file names; checked anyway. */
const filePath = (reportId: string) => {
  if (!/^rep_[a-f0-9]{8,32}$/.test(reportId)) throw new Error("bad report id");
  return path.join(FILES, reportId);
};

export function saveFile(reportId: string, data: Buffer) {
  fs.mkdirSync(FILES, { recursive: true });
  fs.writeFileSync(filePath(reportId), data);
}

export function readFile(reportId: string): Buffer | null {
  try {
    return fs.readFileSync(filePath(reportId));
  } catch {
    return null;
  }
}
