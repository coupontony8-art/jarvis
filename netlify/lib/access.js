// Private code check shared by the functions the app calls (chat, notify, sync-events).
//
// The app sends the code in the x-gremlin-code header (URI-encoded). The first device to
// save a code in Settings claims the app: a salted hash is kept in the JSONBin record under
// `access`, and from then on requests without the matching code get a 401. The code itself
// is never stored on the server or in this (public) repo. Until a code is claimed,
// everything works as before.
//
// Forgot the code? Add 1 to ACCESS_VERSION and deploy: the old lock stops counting and the
// next code saved in Settings becomes the new one.
const crypto = require("crypto");

const ACCESS_VERSION = 1;
const MIN_LENGTH = 8;
const RECHECK_MS = 60 * 1000;

const BIN_ID = process.env.JSONBIN_BIN_ID;
const API_KEY = process.env.JSONBIN_API_KEY;

// Only a lock is cached, never "no lock yet", so a new code takes effect everywhere at once
let cached = null, cachedAt = 0;

async function readRecord() {
  const res = await fetch(`https://api.jsonbin.io/v3/b/${BIN_ID}/latest`, { headers: { "X-Master-Key": API_KEY } });
  if (!res.ok) throw new Error(`JSONBin read failed (${res.status})`);
  return (await res.json())?.record || {};
}

// → { access, record }, straight from JSONBin
async function readAccess() {
  const record = await readRecord();
  const access = record.access;
  cached = access?.hash && access.v === ACCESS_VERSION ? access : null;
  cachedAt = Date.now();
  return { access: cached, record };
}

const hashCode = (code, salt) => crypto.scryptSync(code, salt, 32).toString("hex");

function createAccess(code) {
  const salt = crypto.randomBytes(16).toString("hex");
  return { v: ACCESS_VERSION, salt, hash: hashCode(code, salt) };
}

function matches(access, code) {
  if (!code) return false;
  return crypto.timingSafeEqual(Buffer.from(hashCode(code, access.salt), "hex"), Buffer.from(access.hash, "hex"));
}

function codeFrom(event) {
  const raw = event.headers?.["x-gremlin-code"] || "";
  try { return decodeURIComponent(raw).trim().slice(0, 200); } catch { return ""; }
}

// → { ok:true, access, record, code } (access is null when no code has been claimed yet)
// → { ok:false, status, error }
// fresh: always read JSONBin. Needed before writing, so nothing set by another instance is lost.
async function checkAccess(event, { fresh = false } = {}) {
  const code = codeFrom(event);
  if (!BIN_ID || !API_KEY) return { ok: false, status: 500, error: "JSONBin env vars not set" };
  try {
    let { access, record } = cached && !fresh ? { access: cached } : await readAccess();
    if (!record && code && !matches(access, code) && Date.now() - cachedAt > RECHECK_MS) ({ access, record } = await readAccess());
    if (!access || matches(access, code)) return { ok: true, access, record, code };
    return { ok: false, status: 401, error: code ? "That private code doesn't match." : "This device needs the private code. Add it in ⚙ Settings." };
  } catch (e) {
    console.error("Access check failed:", e.message);
    // Never fall open, and never let a sync overwrite a lock it couldn't read
    return { ok: false, status: 503, error: "Couldn't check the private code just now. Try again in a minute." };
  }
}

function rememberAccess(access) { cached = access; cachedAt = Date.now(); }

module.exports = { readRecord, checkAccess, createAccess, rememberAccess, MIN_LENGTH };
