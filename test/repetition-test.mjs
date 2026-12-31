/**
 * 棋例裁定单测：用 FEN 搭几个最小局面，走成三次重复，检查判词。
 * 运行：node test/repetition-test.mjs
 */
import "../lib/engine.js";
import "../lib/repetition.js";

const XQ = globalThis.XQ;
const REP = globalThis.XQREP;

const PIECES = { k: 1, a: 2, b: 3, n: 4, r: 5, c: 6, p: 7 };

function fromFen(fen) {
	const [board, side] = fen.trim().split(/\s+/);
	const p = new XQ.Position();
	p.bd = new Int8Array(90);
	const rows = board.split("/");
	if (rows.length !== 10) throw new Error("bad fen rows " + rows.length);
	for (let r = 0; r < 10; r++) {
		const y = 9 - r;
		let x = 0;
		for (const ch of rows[r]) {
			if (/\d/.test(ch)) { x += Number(ch); continue; }
			const t = PIECES[ch.toLowerCase()];
			if (!t) throw new Error("bad piece " + ch);
			p.bd[y * 9 + x] = t | (ch === ch.toUpperCase() ? 0 : 8);
			x++;
		}
		if (x !== 9) throw new Error("bad row " + rows[r]);
	}
	p.side = side === "b" ? 1 : 0;
	p.recomputeHash();
	return p;
}

/** 按 UCCI 着法串（如 "d0e0"）走子，返回起始局面和 history。 */
function play(fen, moves) {
	const start = fromFen(fen);
	const p = start.clone();
	const history = [];
	for (const ucci of moves) {
		const from = Number(ucci[1]) * 9 + (ucci.charCodeAt(0) - 97);
		const to = Number(ucci[3]) * 9 + (ucci.charCodeAt(2) - 97);
		const mv = from * 100 + to;
		if (XQ.legalMoves(p).indexOf(mv) < 0) throw new Error("illegal " + ucci + " at ply " + history.length);
		const capPiece = p.bd[to];
		const side = p.side;
		p.makeMove(mv);
		history.push({ mv, side, cap: capPiece !== 0, capPiece, hash: p.hash });
	}
	return { start, history };
}

function check(name, fen, moves, expect) {
	const { start, history } = play(fen, moves);
	const j = REP.judge(history, start);
	const got = j ? (j.loser === null ? "draw" : j.loser === 0 ? "red-loses" : "black-loses") : "none";
	const ok = got === expect;
	console.log((ok ? "PASS" : "FAIL") + "  " + name + "  -> " + got + (j ? " (" + j.reason + ")" : ""));
	if (!ok) process.exitCode = 1;
}

// 1) 双方各走闲着的车，三次重复 → 和
check(
	"双方均闲",
	"3k4r/9/9/9/9/9/9/9/9/R3K4 w",
	["a0a1", "i9i8", "a1a0", "i8i9", "a0a1", "i9i8", "a1a0", "i8i9", "a0a1", "i9i8", "a1a0", "i8i9", "a0a1", "i9i8", "a1a0", "i8i9"],
	"draw"
);

// 2) 红车长将 → 红负
check(
	"红方长将",
	"3k5/9/9/9/9/9/9/9/9/3R4K b",
	["d9e9", "d0e0", "e9d9", "e0d0", "d9e9", "d0e0", "e9d9", "e0d0", "d9e9", "d0e0"],
	"red-loses"
);

// 3) 红车长捉黑马 → 红负
check(
	"红方长捉",
	"3k5/9/9/9/4n4/9/9/9/9/3R4K w",
	["d0e0", "e5g6", "e0g0", "g6e5", "g0e0", "e5g6", "e0g0", "g6e5", "g0e0"],
	"red-loses"
);

// 4) 标准开局：双方跳马又跳回，三次重复 → 和（验证默认开局哈希参与循环）
{
	const start = new XQ.Position();
	const p = start.clone();
	const history = [];
	const moves = ["h0g2", "h9g7", "g2h0", "g7h9", "h0g2", "h9g7", "g2h0", "g7h9", "h0g2", "h9g7", "g2h0", "g7h9", "h0g2", "h9g7", "g2h0", "g7h9"];
	for (const ucci of moves) {
		const from = Number(ucci[1]) * 9 + (ucci.charCodeAt(0) - 97);
		const to = Number(ucci[3]) * 9 + (ucci.charCodeAt(2) - 97);
		const mv = from * 100 + to;
		if (XQ.legalMoves(p).indexOf(mv) < 0) throw new Error("illegal " + ucci);
		const side = p.side;
		p.makeMove(mv);
		history.push({ mv, side });
	}
	const j = REP.judge(history, start);
	const got = j ? (j.loser === null ? "draw" : "side-loses") : "none";
	console.log((got === "draw" ? "PASS" : "FAIL") + "  标准开局循环  -> " + got + (j ? " (" + j.reason + ")" : ""));
	if (got !== "draw") process.exitCode = 1;
}

// 5) 次数门槛：长将必须“循环达三次”才判，第二循环不判；peek 在第二循环给提示
{
	const fen = "3k5/9/9/9/9/9/9/9/9/3R4K b";
	const moves = ["d9e9", "d0e0", "e9d9", "e0d0", "d9e9", "d0e0", "e9d9", "e0d0", "d9e9", "d0e0"];
	const full = play(fen, moves);
	const expectAt = [[4, "none"], [6, "none"], [8, "none"], [10, "red-loses"]];
	let ok = true;
	for (const [n, want] of expectAt) {
		const j = REP.judge(full.history.slice(0, n), full.start);
		const got = j ? (j.loser === null ? "draw" : j.loser === 0 ? "red-loses" : "black-loses") : "none";
		if (got !== want) ok = false;
		console.log((got === want ? "PASS" : "FAIL") + "  长将第 " + n + " 手 -> " + got + (j ? " (" + j.reason + ")" : ""));
	}
	const peek8 = REP.peek(full.history.slice(0, 8), full.start);
	const warnOk = peek8.count === 3 && peek8.limit === 5 && peek8.redStreak.count === 4;
	console.log((warnOk ? "PASS" : "FAIL") + "  第二循环提示 -> count=" + peek8.count + "/" + peek8.limit + " streak=" + peek8.redStreak.count);
	if (!ok || !warnOk) process.exitCode = 1;
}
