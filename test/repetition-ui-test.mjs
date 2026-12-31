// CDP 界面测试：双方重复走子，检查 UI 是否按棋例判和（而不是一律和棋/无提示）。
import { setTimeout as sleep } from "node:timers/promises";

const BASE = process.env.XQ_CDP || "http://127.0.0.1:9334";
const PAGE = process.env.XQ_PAGE || "http://127.0.0.1:5999/api/dsh-xiangqi/play?xqtest=1";

let ws, id = 0;
const pending = new Map();
function send(method, params = {}, sessionId) {
	return new Promise((res, rej) => {
		const msg = { id: ++id, method, params };
		if (sessionId) msg.sessionId = sessionId;
		pending.set(msg.id, { res, rej });
		ws.send(JSON.stringify(msg));
	});
}

async function main() {
	const ver = await (await fetch(BASE + "/json/version")).json();
	ws = new WebSocket(ver.webSocketDebuggerUrl);
	await new Promise((r) => (ws.onopen = r));
	ws.onmessage = (ev) => {
		const m = JSON.parse(ev.data);
		if (m.id && pending.has(m.id)) {
			const p = pending.get(m.id); pending.delete(m.id);
			m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result);
		}
	};
	const { targetId } = await send("Target.createTarget", { url: PAGE });
	const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
	const S = (m, p) => send(m, p, sessionId);
	await S("Page.enable");
	await S("Runtime.enable");
	await sleep(2500);

	async function evalJs(expr) {
		const r = await S("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
		if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
		return r.result.value;
	}

	const state0 = await evalJs("__xqTest.state()");
	console.log("XQREP loaded:", state0.rep);

	const moves = ["h0g2", "h9g7", "g2h0", "g7h9", "h0g2", "h9g7", "g2h0", "g7h9", "h0g2", "h9g7", "g2h0", "g7h9", "h0g2", "h9g7", "g2h0", "g7h9"];
	const state = await evalJs(`(() => {
		__xqTest.reset();
		let rows = [];
		for (const m of ${JSON.stringify(moves)}) {
			__xqTest.apply(m);
			const s = __xqTest.state();
			rows.push({ m, status: s.status, over: s.over, judge: s.judge && s.judge.reason, moves: s.moves, posHash: s.posHash, hashes: s.lastHashes });
		}
		return { rows, state: __xqTest.state() };
	})()`);

	console.log("rows:", JSON.stringify(state.rows, null, 1));
	const final = state.state;
	console.log("status:", final.status);
	console.log("banner:", final.banner);
	console.log("moves:", final.moves, "over:", final.over);
	console.log("judge:", JSON.stringify(final.judge));

	const ok = final.over && /和棋/.test(final.banner) && /双方均为允许着法/.test(final.status);
	console.log(ok ? "PASS  UI 重复局面按棋例判和" : "FAIL  UI 重复局面裁定");
	if (!ok) process.exitCode = 1;

	// 第二局：红方长将，应判红负，而不是和棋
	const perpetual = await evalJs(`(() => {
		__xqTest.load("3k5/9/9/9/9/9/9/9/9/3R4K b");
		for (const m of ["d9e9","d0e0","e9d9","e0d0","d9e9","d0e0","e9d9","e0d0","d9e9","d0e0"]) __xqTest.apply(m);
		return __xqTest.state();
	})()`);
	console.log("perpetual status:", perpetual.status);
	console.log("perpetual banner:", (perpetual.banner || "").trim().split(/\s+/).slice(0, 6).join(" "));
	const ok2 = perpetual.over && /长将/.test(perpetual.status) && /红方/.test(perpetual.status) && /你输了/.test(perpetual.banner);
	console.log(ok2 ? "PASS  UI 长将判负" : "FAIL  UI 长将判负");
	if (!ok2) process.exitCode = 1;

	// 第三局：红方长捉黑马，应判红负
	const chase = await evalJs(`(() => {
		__xqTest.load("3k5/9/9/9/4n4/9/9/9/9/3R4K w");
		for (const m of ["d0e0","e5g6","e0g0","g6e5","g0e0","e5g6","e0g0","g6e5","g0e0"]) __xqTest.apply(m);
		return __xqTest.state();
	})()`);
	console.log("chase status:", chase.status);
	const ok3 = chase.over && /长捉/.test(chase.status) && /红方/.test(chase.status);
	console.log(ok3 ? "PASS  UI 长捉判负" : "FAIL  UI 长捉判负");
	if (!ok3) process.exitCode = 1;

	// 第四局：走到第 4 次将军（8 手），不应判负，但状态栏应提示“再将军 1 次”
	const warn = await evalJs(`(() => {
		__xqTest.load("3k5/9/9/9/9/9/9/9/9/3R4K b");
		for (const m of ["d9e9","d0e0","e9d9","e0d0","d9e9","d0e0","e9d9","e0d0"]) __xqTest.apply(m);
		return __xqTest.state();
	})()`);
	console.log("warn status:", warn.status);
	const ok4 = !warn.over && /已连续 4 次将军/.test(warn.status) && /再将军 1 次将判负/.test(warn.status);
	console.log(ok4 ? "PASS  UI 第二循环提示" : "FAIL  UI 第二循环提示");
	if (!ok4) process.exitCode = 1;

	ws.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
