/* 引擎自对弈冒烟：node test/selfplay.cjs [ply=120] [depth=3] */
require("../lib/engine.js");
const XQ = globalThis.XQ;
const maxPlies = Number(process.argv[2] || 120);
const depth = Number(process.argv[3] || 3);
const p = new XQ.Position();
const hist = [];
let result = "unfinished";
for (let i = 0; i < maxPlies; i++) {
	const legal = XQ.legalMoves(p);
	if (legal.length === 0) { result = (p.side === XQ.constants.RED ? "黑方胜" : "红方胜") + "（将死/困毙）"; break; }
	const r = XQ.think(p, { maxDepth: depth, timeMs: 120 });
	const mv = legal.indexOf(r.move) >= 0 ? r.move : legal[0];
	hist.push(XQ.moveToChinese(p, mv));
	p.makeMove(mv);
}
let pieces = 0;
for (let i = 0; i < 90; i++) if (p.bd[i]) pieces++;
console.log("plies:", hist.length, "result:", result, "pieces left:", pieces);
console.log("tail:", hist.slice(-10).join(" "));
process.exit(result === "unfinished" || result.includes("胜") ? 0 : 1);
