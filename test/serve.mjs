// 最小静态服务器：把 lib/ 下的界面文件挂到 /api/dsh-xiangqi/* 便于本地浏览器测试
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, resolve } from "node:path";

const LIB = resolve(import.meta.dirname, "..", "lib");
const MAP = {
	"/api/dsh-xiangqi/play": ["play.html", "text/html; charset=utf-8"],
	"/api/dsh-xiangqi/ui.js": ["ui.js", "text/javascript; charset=utf-8"],
	"/api/dsh-xiangqi/engine.js": ["engine.js", "text/javascript; charset=utf-8"],
	"/api/dsh-xiangqi/repetition.js": ["repetition.js", "text/javascript; charset=utf-8"],
	"/api/dsh-xiangqi/records.js": ["records.js", "text/javascript; charset=utf-8"],
	"/api/dsh-xiangqi/lessons.js": ["lessons.js", "text/javascript; charset=utf-8"]
};

const server = createServer(async (req, res) => {
	const url = new URL(req.url, "http://localhost");
	const hit = MAP[url.pathname];
	if (!hit) { res.writeHead(404); res.end("not found"); return; }
	try {
		const buf = await readFile(join(LIB, hit[0]));
		res.writeHead(200, { "content-type": hit[1], "cache-control": "no-store" });
		res.end(buf);
	} catch (e) {
		res.writeHead(500); res.end(String(e));
	}
});

server.listen(5999, "127.0.0.1", () => console.log("http://127.0.0.1:5999/api/dsh-xiangqi/play"));
