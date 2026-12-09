/**
 * Test helper: snapshots every JSON file in data/ and restores it later, so
 * a test run never leaves changed data behind (uploads included).
 *
 * Require this BEFORE requiring the server: starting the server already
 * writes data (F2 auto-closes expired job postings).
 *
 * Author: M M Tariqul Islam Siam (23101118)
 */
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const UPLOADS_DIR = path.join(__dirname, '..', '..', 'uploads');

function take() {
  const files = {};
  for (const name of fs.readdirSync(DATA_DIR)) {
    if (name.endsWith('.json')) files[name] = fs.readFileSync(path.join(DATA_DIR, name));
  }
  const hadUploads = fs.existsSync(UPLOADS_DIR);
  return {
    restore() {
      for (const name of fs.readdirSync(DATA_DIR)) {
        if (name.endsWith('.json') && !files[name]) fs.unlinkSync(path.join(DATA_DIR, name));
      }
      for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(DATA_DIR, name), content);
      if (!hadUploads) fs.rmSync(UPLOADS_DIR, { recursive: true, force: true });
    }
  };
}

module.exports = { take };
