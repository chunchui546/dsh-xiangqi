/* Perft 与基本规则回归：node test/perft.cjs */
require("../lib/engine.js");
const XQ = globalThis.XQ;
const K = XQ.constants.K, R = XQ.constants.R, RED = XQ.constants.RED, BLACK = XQ.constants.BLACK;
const BLACK_BIT = 8;

let ok = true;
const expect = [44, 1920, 79666];
for (let d = 1; d <= 3; d++) {
	const n = XQ.perft(new XQ.Position(), d);
	const pass = n === expect[d - 1];
	ok = ok && pass;
	console.log(`perft(${d}) = ${n} (expect ${expect[d - 1]}) ${pass ? "PASS" : "FAIL"}`);
}

// 将帅照面：红车在 e5，若离开 e 路会暴露帅脸 → 该着法必须被过滤
const q = new XQ.Position();
q.bd.fill(0);
q.bd[4] = K;                  // 红帅 e0
q.bd[4 + 9 * 9] = K | BLACK_BIT; // 黑将 e9
q.bd[49] = R;                 // 红车 e5
q.side = RED;
q.recomputeHash();
const legal = XQ.legalMoves(q);
const expose = 4945; // e5 -> a5
const hasExpose = legal.indexOf(expose) >= 0;
const anyOther = legal.some((m) => m !== expose);
console.log(`fly-general: legal=${legal.length}, exposes=${hasExpose} (expect false), others=${anyOther} (expect true)`);
ok = ok && !hasExpose && anyOther;

console.log(ok ? "ALL PASS" : "HAS FAILURE");
process.exit(ok ? 0 : 1);
