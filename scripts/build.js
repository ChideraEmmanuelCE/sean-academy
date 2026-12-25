const fs = require("node:fs");
const path = require("node:path");

const requiredFiles = ["index.html", "app.js", "styles.css"];
const missing = requiredFiles.filter((file) => !fs.existsSync(path.resolve(process.cwd(), file)));

if (missing.length) {
  console.error("Sean Online School build failed. Missing required files:", missing.join(", "));
  process.exit(1);
}

console.log("Sean Online School: static frontend build checks passed.");
console.log("Vercel will serve the existing root-level frontend assets.");
