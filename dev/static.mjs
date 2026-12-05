// Shows the built site on your own computer: npm run preview  →  http://localhost:5173
// For local use only; it listens on this computer and nowhere else.
import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "dist");
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".webmanifest": "application/manifest+json" };
const port = Number(process.env.PORT || 5173);
http.createServer(async (req, res) => {
  try {
    let name = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (name === "/") name = "/index.html";
    const file = path.join(root, name);
    if (!file.startsWith(root + path.sep)) throw new Error("outside");
    const body = await readFile(file);
    res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-cache" });
    res.end(body);
  } catch { res.writeHead(404); res.end("Not found. Did you run: npm run build ?"); }
}).listen(port, "localhost", () => console.log(`Koottu is running at http://localhost:${port}  (press Ctrl+C to stop)`));
