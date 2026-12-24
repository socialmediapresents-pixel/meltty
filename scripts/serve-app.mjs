// iPhone アプリの中と同じ決まりで out/ を配る。拡張子のない住所には、いつも最初の画面を返す（Capacitor の CapacitorRouter と同じ）
import { createReadStream, existsSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2" };
createServer((request, response) => {
  const path = normalize(decodeURIComponent(new URL(request.url, "http://app").pathname));
  const file = join("out", extname(path) ? path : "index.html");
  if (path.includes("..") || !existsSync(file)) return response.writeHead(404).end();
  response.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "text/plain" });
  createReadStream(file).pipe(response);
}).listen(Number(process.argv[2] ?? 3300), "127.0.0.1");
