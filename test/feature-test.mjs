// CDP 功能测试：提示 / 走子 / 吃子栏 / 棋谱弹窗 / 悔棋
import { setTimeout as sleep } from "node:timers/promises";

const BASE = "http://127.0.0.1:9334";
const PAGE = "http://127.0.0.1:5999/api/dsh-xiangqi/play";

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
	await sleep(2200);

	async function evalJs(expr) {
		const r = await S("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
		if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
		return r.result.value;
	}
	const click = (x, y) => evalJs(`(() => {
		const b = document.querySelector('#board');
		const r = b.getBoundingClientRect();
		const cw = r.width / 9, ch = r.height / 10;
		b.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: r.left + ${x} * cw + cw / 2, clientY: r.top + ${y} * ch + ch / 2 }));
		return true;
	})()`);

	const report = {};
	report.ready = await evalJs("!!document.querySelector('#board .piece')");
	await evalJs("localStorage.removeItem('xq.game'); localStorage.removeItem('xq.skin'); true");
	await S("Page.reload", {});
	await sleep(2200);

	// 1) 提示
	await evalJs("document.querySelector('#hint').click()");
	await sleep(1600);
	report.hintStatus = await evalJs("document.querySelector('#status').textContent");
	report.hintRings = await evalJs("document.querySelectorAll('#board .hint').length");

	// 2) 炮二平五（屏幕 dy=7 → 炮在 (7,7)? 红炮 board y=2 => screen y=7）
	await click(7, 7); await click(4, 7);
	await sleep(1200);
	report.afterMove1 = await evalJs("document.querySelector('#moves li').textContent");
	report.hintRingsAfterMove = await evalJs("document.querySelectorAll('#board .hint').length");
	report.lastRings = await evalJs("document.querySelectorAll('#board .lastRing').length");

	// 3) 炮五进四吃中卒（board (4,2)->(4,6)，屏幕 y 7->3）
	await sleep(1200);
	await click(4, 7); await click(4, 3);
	await sleep(4000);
	report.move2 = await evalJs("document.querySelectorAll('#moves li')[1] ? document.querySelectorAll('#moves li')[1].textContent : ''");
	report.takenRed = await evalJs("document.querySelector('#takenRed').textContent");
	report.pieceCount = await evalJs("document.querySelectorAll('#board .piece').length");
	report.lastRings2 = await evalJs("document.querySelectorAll('#board .lastRing').length");

	// 4) 棋谱（剪贴板不可用时应弹窗）
	await evalJs("document.querySelector('#copy').click()");
	await sleep(700);
	report.notaVisible = await evalJs("(() => { const d = document.querySelector('#notaDlg'); return d && !d.hidden; })()");
	report.notaText = await evalJs("(() => { const t = document.querySelector('#notaDlg textarea'); return t ? t.value : ''; })()");
	await evalJs("document.querySelector('#notaDlg .x').click()");

	// 5) 悔棋
	await evalJs("document.querySelector('#undo').click()");
	await sleep(900);
	report.undoRows = await evalJs("document.querySelectorAll('#moves li').length");
	report.undoStatus = await evalJs("document.querySelector('#status').textContent");

	// 6) 刷新后应恢复上一局
	await S("Page.reload", {});
	await sleep(2600);
	report.restoredRows = await evalJs("document.querySelectorAll('#moves li').length");
	report.restoredFirst = await evalJs("(document.querySelector('#moves li')||{}).textContent || ''");
	report.restoredStatus = await evalJs("document.querySelector('#status').textContent");
	report.restoredPieces = await evalJs("document.querySelectorAll('#board .piece').length");

	console.log(JSON.stringify(report, null, 2));
	await send("Target.closeTarget", { targetId });
}

main().catch((e) => { console.error("FAIL", e); process.exitCode = 1; })
	.finally(() => { try { ws && ws.close(); } catch {} setTimeout(() => process.exit(), 300); });
