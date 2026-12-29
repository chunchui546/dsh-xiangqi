// 生成开局库：常见红方第一手 → 黑方应手 的 Zobrist 哈希
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const code = fs.readFileSync(path.join(__dirname, "..", "lib", "engine.js"), "utf8");
const sandbox = { console };
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(code, sandbox);
const XQ = sandbox.XQ;

const mv = (x1, y1, x2, y2) => (y1 * 9 + x1) * 100 + (y2 * 9 + x2);

// 红方第一手：id -> [from,to]
const red = {
  "pao2-5": mv(7, 2, 4, 2), // 炮二平五
  "pao8-5": mv(1, 2, 4, 2), // 炮八平五
  "ma2-3": mv(7, 0, 6, 2),  // 马二进三
  "ma8-7": mv(1, 0, 2, 2),  // 马八进七
  "bing7-1": mv(2, 3, 2, 4), // 兵七进一
  "bing3-1": mv(6, 3, 6, 4), // 兵三进一
  "xiang3-5": mv(6, 0, 4, 2), // 相三进五
  "xiang7-5": mv(2, 0, 4, 2)  // 相七进五
};

// 黑方应手（在红方第一手之后）
const blackReply = {
  "ma8-7": mv(7, 9, 6, 7),  // 马8进7
  "ma2-3": mv(1, 9, 2, 7),  // 马2进3
  "zu7-1": mv(6, 6, 6, 5),  // 卒7进1
  "zu3-1": mv(2, 6, 2, 5),  // 卒3进1
  "pao2-3": mv(1, 7, 2, 7), // 炮2平3
  "pao8-7": mv(7, 7, 6, 7)  // 炮8平7
};

const map = {
  "pao2-5": "ma8-7",
  "pao8-5": "ma2-3",
  "ma2-3": "zu7-1",
  "ma8-7": "zu3-1",
  "bing7-1": "pao2-3",
  "bing3-1": "pao8-7",
  "xiang3-5": "ma2-3",
  "xiang7-5": "ma8-7"
};

const out = {};
const lines = [];
for (const [id, m] of Object.entries(red)) {
  const p = new XQ.Position();
  XQ.makeMove(p, m);
  const replyId = map[id];
  const r = blackReply[replyId];
  const legal = XQ.legalMoves(p);
  if (legal.indexOf(r) < 0) {
    console.error("ILLEGAL reply for", id, replyId);
    process.exit(1);
  }
  out[p.hash >>> 0] = r;
  lines.push(id + " -> " + replyId + "  hash=" + (p.hash >>> 0));
}
console.log(lines.join("\n"));
console.log(JSON.stringify(out, null, 0));
fs.writeFileSync(path.join(__dirname, "book.json"), JSON.stringify(out, null, 2));
