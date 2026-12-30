/**
 * dsh-xiangqi — 宿主半边。
 *
 * 只做一件事：把 `lib` 目录里的三个静态资源按同源路由发出去。棋盘、规则、
 * 引擎、交互全部在浏览器里跑（`platform: "web"` 的客户端半边负责挂一个浮层
 * 面板，面板里嵌 `play.html`）。因此这个插件不接 `llm`、不花模型额度，也不
 * 会拖慢任何一帧。
 *
 * 资源是**每次请求现读盘**并回 `no-store`：插件客户端 bundle 会被 DSH 以
 * immutable 缓存一年，只有页面走独立路由、现读现发，改完刷新就能看到。
 *
 * @module dsh-xiangqi
 */

import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { isTrustedRequest } from "./trust.js";

export const name = "xiangqi";

/** 本插件只依赖 web server；不注入 llm。 */
export const inject = ["webServer"];

const here = dirname(fileURLToPath(import.meta.url));

/** 路由前缀。 */
export const BASE = "/api/dsh-xiangqi";

/** 路由表：路径 → [文件名, Content-Type]。 */
const ASSETS = Object.freeze([
	[`${BASE}/play`, "play.html", "text/html; charset=utf-8"],
	[`${BASE}/engine.js`, "engine.js", "text/javascript; charset=utf-8"],
	[`${BASE}/repetition.js`, "repetition.js", "text/javascript; charset=utf-8"],
	[`${BASE}/records.js`, "records.js", "text/javascript; charset=utf-8"],
	[`${BASE}/lessons.js`, "lessons.js", "text/javascript; charset=utf-8"],
	[`${BASE}/ui.js`, "ui.js", "text/javascript; charset=utf-8"]
]);

/**
 * 把一次静态资源请求答完。
 *
 * @param req - HTTP 请求。
 * @param res - HTTP 响应。
 * @param file - `lib` 下的文件名。
 * @param type - Content-Type。
 * @param trustedHosts - 受信 authority 列表。
 */
async function serve(req, res, file, type, trustedHosts) {
	if (!isTrustedRequest(req, trustedHosts)) {
		res.writeHead(403, { "content-type": "text/plain; charset=utf-8" });
		res.end("forbidden");
		return;
	}
	let body;
	try {
		body = await readFile(join(here, file));
	} catch {
		res.writeHead(500, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
		res.end(`${file} is missing`);
		return;
	}
	res.writeHead(200, {
		"content-type": type,
		"content-length": body.length,
		"cache-control": "no-store, must-revalidate"
	});
	res.end(body);
}

/**
 * 挂载插件。
 *
 * @param ctx - 宿主插件上下文。
 * @param config - loader 配置。
 */
export function apply(ctx, config) {
	const settings = { enabled: true, ...(config ?? {}) };
	if (!settings.enabled) {
		console.log("[dsh-xiangqi] disabled by configuration");
		return;
	}
	const server = ctx.get("webServer");
	if (server === undefined || typeof server.register !== "function") {
		console.warn("[dsh-xiangqi] no webServer service — game routes not registered");
		return;
	}
	const trustedHosts = ctx.get("webRuntime")?.trustedHosts ?? [];
	const disposers = ASSETS.map(([path, file, type]) =>
		server.register({
			kind: "exact",
			path,
			handler: (req, res) => serve(req, res, file, type, trustedHosts)
		})
	);
	ctx.effect(() => () => {
		for (const dispose of disposers) {
			if (typeof dispose === "function") dispose();
		}
	}, "dsh-xiangqi: game routes");
	console.log(`[dsh-xiangqi] game page ready at ${BASE}/play`);
}
