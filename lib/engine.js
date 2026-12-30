/**
 * 中国象棋引擎（浏览器端，无依赖）。
 *
 * 设计取法于公开的象棋引擎写法（ElephantEye / 象棋小巫师一脉）：
 *   1. 局面用 90 格数组 + Zobrist 增量哈希；
 *   2. 评估 = 子力价值 + 位置价值表 + 兵型 + 将帅安全 + 车路畅通 + 兑子倾向；
 *   3. 搜索 = 迭代加深 alpha-beta + 置换表 + 静态搜索 + 历史/杀手启发。
 *
 * 位置价值表按棋理手写，不抄任何具体引擎的表：
 *   车占要道、马忌边线、炮镇中路、兵过河当车用、士象轻动要扣分。
 *
 * 坐标：index = y*9 + x，y=0 是红方底线，x=0 是红方最左路（UCCI 的 a 路）。
 */
(function (global) {
	"use strict";

	/* ============================ 常量 ============================ */

	var K = 1, A = 2, B = 3, N = 4, R = 5, C = 6, P = 7;
	var RED = 0, BLACK = 1;
	var INF = 1e9;
	var MATE = 100000;

	var VAL = [0, 0, 200, 200, 420, 900, 450, 100];

	var PIECE_CHAR = [
		["", "帅", "仕", "相", "马", "车", "炮", "兵"],
		["", "将", "士", "象", "马", "车", "炮", "卒"]
	];
	var FILE_NUM_RED = ["九", "八", "七", "六", "五", "四", "三", "二", "一"];
	var FILE_NUM_BLK = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
	var NUM_RED = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九"];

	function sideOf(p) { return p > 8 ? BLACK : RED; }
	function typeOf(p) { return p & 7; }
	function onBoard(x, y) { return x >= 0 && x < 9 && y >= 0 && y < 10; }
	function inPalace(x, y, side) {
		if (x < 3 || x > 5) return false;
		return side === RED ? y >= 0 && y <= 2 : y >= 7 && y <= 9;
	}

	/* ============================ Zobrist ============================ */

	var rndState = 0x9e3779b9 | 0;
	function rnd() {
		rndState ^= rndState << 13;
		rndState ^= rndState >>> 17;
		rndState ^= rndState << 5;
		return rndState | 0;
	}
	var ZOB = new Int32Array(90 * 16);
	for (var zi = 0; zi < ZOB.length; zi++) ZOB[zi] = rnd();
	var ZOB_SIDE = rnd();

	/* ============================ 开局库 ============================ */
	// 常见红方第一手之后的局面哈希 → 黑方应手；另含 AI 执红时的第一手
	var BOOK = {
		1984493815: 2522, // 初始局面：炮二平五
		1490594175: 8869, // 炮二平五 → 马8进7
		4092494667: 8265, // 炮八平五 → 马2进3
		400113704: 6051,  // 马二进三 → 卒7进1
		4288393893: 5647, // 马八进七 → 卒3进1
		2920537111: 6465, // 兵七进一 → 炮2平3
		2625808574: 7069, // 兵三进一 → 炮8平7
		3952378286: 8265, // 相三进五 → 马2进3
		4228342793: 8869  // 相七进五 → 马8进7
	};

	function bookMove(pos) {
		var m = BOOK[pos.hash >>> 0];
		if (m === undefined) return -1;
		var legal = legalMoves(pos);
		for (var i = 0; i < legal.length; i++) if (legal[i] === m) return m;
		return -1;
	}

	/* ============================ 位置价值表 ============================ */

	function buildPst(fn) {
		var table = new Int16Array(90);
		for (var y = 0; y < 10; y++) {
			for (var x = 0; x < 9; x++) table[y * 9 + x] = fn(x, y);
		}
		return table;
	}

	var PAWN_ADV = [0, 0, 0, 0, 10, 32, 58, 78, 90, 96];

	var PST = [];
	PST[K] = buildPst(function (x, y) {
		// 将帅：待在九宫，离开底线略加分（出帅助攻），但出了九宫就是灾难
		var v = y <= 2 ? 0 : -30;
		if (x === 4) v += 6;
		return v;
	});
	PST[A] = buildPst(function (x, y) {
		return y <= 2 && (x === 3 || x === 5) ? 8 : -10;
	});
	PST[B] = buildPst(function (x, y) {
		// 中相/连环相好，飞边相差
		if (y === 2 && x === 4) return 10;
		if (y === 0 && (x === 2 || x === 6)) return 8;
		if (y === 4 && (x === 2 || x === 6)) return 10;
		return -8;
	});
	PST[N] = buildPst(function (x, y) {
		// 马：占中、盘河好；“马走边，必受牵”
		var v = (4 - Math.abs(x - 4)) * 4;
		if (x === 0 || x === 8) v -= 12;
		if (y >= 3 && y <= 6) v += 10;
		if (y >= 7) v += 4;
		return v;
	});
	PST[R] = buildPst(function (x, y) {
		// 车：占中、巡河、过河（车占卒林）都加分
		var v = (4 - Math.abs(x - 4)) * 3;
		if (y === 4) v += 12;
		if (y >= 5) v += 10;
		return v;
	});
	PST[C] = buildPst(function (x, y) {
		// 炮：镇中路（中炮）最值钱，其次巡河炮、沉底炮
		var v = (4 - Math.abs(x - 4)) * 3;
		if (x === 4) v += 16;
		if (y === 2) v += 8;
		if (y === 9) v += 8;
		return v;
	});
	PST[P] = buildPst(function (x, y) {
		// 兵：过河前只值一点，过河后逐格变贵，近九宫最凶
		return PAWN_ADV[y] + (4 - Math.abs(x - 4)) * 3;
	});

	/* ============================ 局面 ============================ */

	function startBoard() {
		var bd = new Int8Array(90);
		var back = [R, N, B, A, K, A, B, N, R];
		for (var x = 0; x < 9; x++) {
			bd[x] = back[x];
			bd[81 + x] = back[x] | 8;
		}
		bd[19] = C; bd[25] = C;
		bd[64] = C | 8; bd[70] = C | 8;
		for (var i = 0; i < 9; i += 2) {
			bd[27 + i] = P;
			bd[54 + i] = P | 8;
		}
		return bd;
	}

	function Position() {
		this.bd = startBoard();
		this.side = RED;
		this.kings = [4, 85];
		this.hash = 0;
		this.undo = [];
		this.recomputeHash();
	}

	Position.prototype.recomputeHash = function () {
		var h = 0;
		for (var sq = 0; sq < 90; sq++) {
			var p = this.bd[sq];
			if (p === 0) continue;
			h ^= ZOB[sq * 16 + p];
			if ((p & 7) === K) this.kings[sideOf(p)] = sq;
		}
		if (this.side === BLACK) h ^= ZOB_SIDE;
		this.hash = h;
	};

	Position.prototype.clone = function () {
		var p = new Position();
		p.bd = new Int8Array(this.bd);
		p.side = this.side;
		p.kings = [this.kings[0], this.kings[1]];
		p.hash = this.hash;
		p.undo = [];
		return p;
	};

	/* ============================ 走法生成 ============================ */

	var KNIGHT_MOVES = [
		[1, 2, 0, 1], [-1, 2, 0, 1], [1, -2, 0, -1], [-1, -2, 0, -1],
		[2, 1, 1, 0], [2, -1, 1, 0], [-2, 1, -1, 0], [-2, -1, -1, 0]
	];
	var BISHOP_MOVES = [[2, 2], [2, -2], [-2, 2], [-2, -2]];
	var ORTHO = [[1, 0], [-1, 0], [0, 1], [0, -1]];

	function genMoves(pos, out, off, capturesOnly, sideOverride) {
		var bd = pos.bd;
		var side = sideOverride === undefined ? pos.side : sideOverride;
		var own = side === RED ? 0 : 8;
		var count = 0;

		function add(from, to) {
			var cap = bd[to];
			if (capturesOnly && cap === 0) return;
			out[off + count++] = from * 100 + to;
		}

		for (var sq = 0; sq < 90; sq++) {
			var p = bd[sq];
			if (p === 0 || (p & 8) !== own) continue;
			var t = p & 7;
			var x = sq % 9, y = (sq / 9) | 0;
			var i, nx, ny, q;

			if (t === R || t === C) {
				for (i = 0; i < 4; i++) {
					var dx = ORTHO[i][0], dy = ORTHO[i][1];
					nx = x + dx; ny = y + dy;
					var screened = false;
					while (onBoard(nx, ny)) {
						q = bd[ny * 9 + nx];
						if (t === R) {
							if (q === 0) add(sq, ny * 9 + nx);
							else { if ((q & 8) !== own) add(sq, ny * 9 + nx); break; }
						} else {
							if (!screened) {
								if (q === 0) add(sq, ny * 9 + nx);
								else screened = true;
							} else {
								if (q !== 0) { if ((q & 8) !== own) add(sq, ny * 9 + nx); break; }
							}
						}
						nx += dx; ny += dy;
					}
				}
			} else if (t === N) {
				for (i = 0; i < 8; i++) {
					var m = KNIGHT_MOVES[i];
					if (!onBoard(x + m[0], y + m[1])) continue;
					if (bd[(y + m[3]) * 9 + (x + m[2])] !== 0) continue;
					q = bd[(y + m[1]) * 9 + (x + m[0])];
					if (q === 0 || (q & 8) !== own) add(sq, (y + m[1]) * 9 + (x + m[0]));
				}
			} else if (t === B) {
				for (i = 0; i < 4; i++) {
					nx = x + BISHOP_MOVES[i][0]; ny = y + BISHOP_MOVES[i][1];
					if (!onBoard(nx, ny)) continue;
					if (side === RED ? ny > 4 : ny < 5) continue;
					if (bd[(y + BISHOP_MOVES[i][1] / 2) * 9 + (x + BISHOP_MOVES[i][0] / 2)] !== 0) continue;
					q = bd[ny * 9 + nx];
					if (q === 0 || (q & 8) !== own) add(sq, ny * 9 + nx);
				}
			} else if (t === A) {
				// 仕：九宫内斜走一步
				for (i = 0; i < 4; i++) {
					var ax = x + (i < 2 ? 1 : -1);
					var ay = y + (i === 0 || i === 3 ? 1 : -1);
					if (!inPalace(ax, ay, side)) continue;
					q = bd[ay * 9 + ax];
					if (q === 0 || (q & 8) !== own) add(sq, ay * 9 + ax);
				}
			} else if (t === K) {
				for (i = 0; i < 4; i++) {
					nx = x + ORTHO[i][0]; ny = y + ORTHO[i][1];
					if (!inPalace(nx, ny, side)) continue;
					q = bd[ny * 9 + nx];
					if (q === 0 || (q & 8) !== own) add(sq, ny * 9 + nx);
				}
			} else if (t === P) {
				var fy = side === RED ? y + 1 : y - 1;
				if (onBoard(x, fy)) {
					q = bd[fy * 9 + x];
					if (q === 0 || (q & 8) !== own) add(sq, fy * 9 + x);
				}
				var crossed = side === RED ? y >= 5 : y <= 4;
				if (crossed) {
					for (i = 0; i < 2; i++) {
						nx = x + (i === 0 ? 1 : -1);
						if (!onBoard(nx, y)) continue;
						q = bd[y * 9 + nx];
						if (q === 0 || (q & 8) !== own) add(sq, y * 9 + nx);
					}
				}
			}
		}
		return count;
	}

	/* ============================ 攻击判断 ============================ */

	function attacked(pos, sq, bySide) {
		var bd = pos.bd;
		var x = sq % 9, y = (sq / 9) | 0;
		var enemy = bySide === RED ? 0 : 8;
		var i, nx, ny, q;

		// 兵/卒：红兵向上吃，过河后可横吃
		if (bySide === RED) {
			if (y >= 1 && bd[(y - 1) * 9 + x] === P) return true;
			if (y >= 5) {
				if (x > 0 && bd[y * 9 + x - 1] === P) return true;
				if (x < 8 && bd[y * 9 + x + 1] === P) return true;
			}
		} else {
			if (y <= 8 && bd[(y + 1) * 9 + x] === (P | 8)) return true;
			if (y <= 4) {
				if (x > 0 && bd[y * 9 + x - 1] === (P | 8)) return true;
				if (x < 8 && bd[y * 9 + x + 1] === (P | 8)) return true;
			}
		}

		// 马：从目标点反推马的位置
		for (i = 0; i < 8; i++) {
			var m = KNIGHT_MOVES[i];
			var kx = x - m[0], ky = y - m[1];
			if (!onBoard(kx, ky)) continue;
			q = bd[ky * 9 + kx];
			if (q === 0 || (q & 8) !== enemy || (q & 7) !== N) continue;
			// 马腿在马那一侧
			if (bd[(ky + m[3]) * 9 + (kx + m[2])] === 0) return true;
		}

		// 象/相
		for (i = 0; i < 4; i++) {
			nx = x + BISHOP_MOVES[i][0]; ny = y + BISHOP_MOVES[i][1];
			if (!onBoard(nx, ny)) continue;
			q = bd[ny * 9 + nx];
			if (q === 0 || (q & 8) !== enemy || (q & 7) !== B) continue;
			if (bd[(y + BISHOP_MOVES[i][1] / 2) * 9 + (x + BISHOP_MOVES[i][0] / 2)] === 0) return true;
		}

		// 车/炮/将（直线）
		for (i = 0; i < 4; i++) {
			var dx = ORTHO[i][0], dy = ORTHO[i][1];
			nx = x + dx; ny = y + dy;
			var screen = 0;
			while (onBoard(nx, ny)) {
				q = bd[ny * 9 + nx];
				if (q !== 0) {
					var sameSide = (q & 8) === enemy;
					var t = q & 7;
					if (screen === 0) {
						if (sameSide && (t === R || t === K)) return true;
						screen = 1;
					} else {
						if (sameSide && t === C) return true;
						break;
					}
				}
				nx += dx; ny += dy;
			}
		}
		return false;
	}

	function inCheck(pos, side) {
		var ksq = pos.kings[side];
		if (ksq < 0) return true;
		return attacked(pos, ksq, side === RED ? BLACK : RED);
	}

	/* ============================ 落子 / 撤销 ============================ */

	Position.prototype.makeMove = function (mv) {
		var from = (mv / 100) | 0, to = mv % 100;
		var bd = this.bd;
		var piece = bd[from];
		var cap = bd[to];
		var undo = {
			mv: mv,
			cap: cap,
			hash: this.hash,
			kings: [this.kings[0], this.kings[1]]
		};
		this.undo.push(undo);

		var h = this.hash;
		if (piece !== 0) h ^= ZOB[from * 16 + piece];
		if (cap !== 0) h ^= ZOB[to * 16 + cap];
		h ^= ZOB[to * 16 + piece];
		h ^= ZOB_SIDE;
		this.hash = h;

		bd[to] = piece;
		bd[from] = 0;
		if ((piece & 7) === K) this.kings[sideOf(piece)] = to;
		this.side = this.side === RED ? BLACK : RED;
		return undo;
	};

	Position.prototype.unmakeMove = function () {
		var undo = this.undo.pop();
		if (!undo) return;
		var mv = undo.mv;
		var from = (mv / 100) | 0, to = mv % 100;
		var piece = this.bd[to];
		this.bd[from] = piece;
		this.bd[to] = undo.cap;
		this.kings[0] = undo.kings[0];
		this.kings[1] = undo.kings[1];
		this.hash = undo.hash;
		this.side = this.side === RED ? BLACK : RED;
	};

	function legalMoves(pos) {
		var buf = new Int32Array(256);
		var n = genMoves(pos, buf, 0, false);
		var result = [];
		for (var i = 0; i < n; i++) {
			var mv = buf[i];
			pos.makeMove(mv);
			if (!inCheck(pos, pos.side === RED ? BLACK : RED)) result.push(mv);
			pos.unmakeMove();
		}
		return result;
	}

	/* ============================ 评估 ============================ */

	function countPieces(pos, side, type) {
		var bd = pos.bd, n = 0;
		var own = side === RED ? 0 : 8;
		for (var sq = 0; sq < 90; sq++) {
			var p = bd[sq];
			if (p !== 0 && (p & 8) === own && (p & 7) === type) n++;
		}
		return n;
	}

	function rookActivity(pos, side) {
		var bd = pos.bd, own = side === RED ? 0 : 8, score = 0;
		for (var sq = 0; sq < 90; sq++) {
			var p = bd[sq];
			if (p === 0 || (p & 8) !== own || (p & 7) !== R) continue;
			var x = sq % 9, y = (sq / 9) | 0;
			var openFiles = 0;
			for (var i = 0; i < 4; i++) {
				var nx = x + ORTHO[i][0], ny = y + ORTHO[i][1], c = 0;
				while (onBoard(nx, ny) && c < 9) {
					if (bd[ny * 9 + nx] !== 0) break;
					c++;
					nx += ORTHO[i][0]; ny += ORTHO[i][1];
				}
				score += c * 2;
				if (i < 2 && c === 0) openFiles++;
			}
			score += openFiles * 6;
		}
		return score;
	}

	function kingSafety(pos, side) {
		var pen = 0;
		var advisors = countPieces(pos, side, A);
		var bishops = countPieces(pos, side, B);
		pen -= (2 - advisors) * 22;
		pen -= (2 - bishops) * 12;

		var ksq = pos.kings[side];
		var x = ksq % 9;
		var bd = pos.bd;
		// 将门被车/炮盯着
		var blockers = 0;
		var kingY = (ksq / 9) | 0;
		for (var y = 0; y < 10; y++) {
			var q = bd[y * 9 + x];
			if (q === 0) continue;
			if (y === kingY) continue;
			if (blockers === 0 && (q & 7) === R && sideOf(q) !== side) pen -= 45;
			blockers++;
		}
		return pen;
	}

	function pawnStructure(pos) {
		var score = 0;
		for (var side = 0; side < 2; side++) {
			var own = side === RED ? 0 : 8;
			for (var sq = 0; sq < 90; sq++) {
				var p = pos.bd[sq];
				if (p === 0 || (p & 8) !== own || (p & 7) !== P) continue;
				var x = sq % 9, y = (sq / 9) | 0;
				var neighbours = 0;
				if (x > 0 && pos.bd[y * 9 + x - 1] === p) neighbours++;
				if (x < 8 && pos.bd[y * 9 + x + 1] === p) neighbours++;
				var bonus = neighbours * 8 + (side === RED ? y : 9 - y) * 2;
				score += side === RED ? bonus : -bonus;
			}
		}
		return score;
	}

	var INITIAL_MATERIAL = 2 * (900 * 2 + 450 * 2 + 420 * 2 + 200 * 2 + 200 * 2 + 100 * 5);

	function evaluate(pos) {
		var bd = pos.bd;
		var score = 0;
		var matRed = 0, matBlack = 0;

		for (var sq = 0; sq < 90; sq++) {
			var p = bd[sq];
			if (p === 0) continue;
			var t = p & 7;
			var x = sq % 9, y = (sq / 9) | 0;
			if (p < 8) {
				score += VAL[t] + PST[t][sq];
				if (t !== K) matRed += VAL[t];
			} else {
				score -= VAL[t] + PST[t][(9 - y) * 9 + x];
				if (t !== K) matBlack += VAL[t];
			}
		}

		score += pawnStructure(pos);
		score += rookActivity(pos, RED) - rookActivity(pos, BLACK);
		score += kingSafety(pos, RED) - kingSafety(pos, BLACK);

		// 兑子倾向：子力领先时，局面越简化对自己越有利；落后时反之
		var total = matRed + matBlack;
		var ratio = Math.max(0, Math.min(1, total / INITIAL_MATERIAL));
		score += (matRed - matBlack) * (1 - ratio) * 0.25;

		return score;
	}

	/** 从「当前走子方」视角看局面分（negamax 需要） */
	function evalSide(pos) {
		return pos.side === RED ? evaluate(pos) : -evaluate(pos);
	}

	/* ============================ 搜索 ============================ */

	var TT = new Map();
	var TT_MAX = 400000;

	var searchCtx = null;

	function probeTt(hash, depth, alpha, beta, ply) {
		var e = TT.get(hash);
		if (e === undefined || e.depth < depth) return null;
		if (e.flag === 0) return e.score;
		if (e.flag === 1 && e.score >= beta) return e.score;
		if (e.flag === 2 && e.score <= alpha) return e.score;
		return null;
	}

	function storeTt(hash, depth, score, flag, mv, ply) {
		if (TT.size > TT_MAX) TT.clear();
		TT.set(hash, { depth: depth, score: score, flag: flag, mv: mv, ply: ply });
	}

	function isRepetition(pos, hashes) {
		var h = pos.hash;
		for (var i = hashes.length - 2; i >= 0 && i >= hashes.length - 24; i -= 2) {
			if (hashes[i] === h) return true;
		}
		return false;
	}

	function scoreMove(pos, mv, ttMove, killers, history) {
		if (mv === ttMove) return 1e7;
		var from = (mv / 100) | 0, to = mv % 100;
		var cap = pos.bd[to];
		if (cap !== 0) return 1e6 + VAL[cap & 7] * 10 - VAL[pos.bd[from] & 7];
		if (killers[0] === mv) return 9e5;
		if (killers[1] === mv) return 8e5;
		return history[mv] | 0;
	}

	function quiesce(ctx, alpha, beta, ply) {
		var pos = ctx.pos;
		ctx.nodes++;
		if ((ctx.nodes & 1023) === 0 && ctx.now() > ctx.deadline) { ctx.stop = true; return alpha; }

		var checked = inCheck(pos, pos.side);
		if (!checked) {
			var stand = evalSide(pos);
			if (stand >= beta) return beta;
			if (stand > alpha) alpha = stand;
		}
		if (ply >= 12) return alpha;

		var buf = ctx.buf;
		var off = ply * MOVE_CAP;
		var n = genMoves(pos, buf, off, !checked);
		var killers = ctx.killers;
		var history = ctx.history;

		for (var i = 0; i < n; i++) {
			var best = -1, bestScore = -1e9;
			for (var j = i; j < n; j++) {
				var s = scoreMove(pos, buf[off + j], 0, killers, history);
				if (s > bestScore) { bestScore = s; best = j; }
			}
			var tmp = buf[off + i]; buf[off + i] = buf[off + best]; buf[off + best] = tmp;
			var mv = buf[off + i];

			pos.makeMove(mv);
			if (inCheck(pos, pos.side === RED ? BLACK : RED)) { pos.unmakeMove(); continue; }
			var score = -quiesce(ctx, -beta, -alpha, ply + 1);
			pos.unmakeMove();
			if (ctx.stop) return alpha;
			if (score >= beta) return beta;
			if (score > alpha) alpha = score;
		}
		return alpha;
	}

	var MOVE_CAP = 96;

	function negamax(ctx, depth, alpha, beta, ply) {
		var pos = ctx.pos;
		ctx.nodes++;
		if ((ctx.nodes & 1023) === 0 && ctx.now() > ctx.deadline) { ctx.stop = true; return 0; }

		if (ply > 0 && isRepetition(pos, ctx.hashes)) return 0;
		if (depth <= 0) return quiesce(ctx, alpha, beta, ply);

		var ttMove = 0;
		var hit = probeTt(pos.hash, depth, alpha, beta, ply);
		if (hit !== null) return hit;
		var entry = TT.get(pos.hash);
		if (entry !== undefined) ttMove = entry.mv;

		if (depth < 6 && inCheck(pos, pos.side)) depth += 1; // 将军延伸（限制层数，防止长将死循环）

		var buf = ctx.buf;
		var off = ply * MOVE_CAP;
		var n = genMoves(pos, buf, off, false);
		var legal = 0;
		var bestScore = -INF;
		var bestMove = 0;
		var alphaOrig = alpha;
		var killers = ctx.killers;
		var plyKillers = [killers[ply * 2], killers[ply * 2 + 1]];

		for (var i = 0; i < n; i++) {
			var best = -1, bs = -1e9;
			for (var j = i; j < n; j++) {
				var sc = scoreMove(pos, buf[off + j], ttMove, plyKillers, ctx.history);
				if (sc > bs) { bs = sc; best = j; }
			}
			var t2 = buf[off + i]; buf[off + i] = buf[off + best]; buf[off + best] = t2;
			var mv = buf[off + i];

			pos.makeMove(mv);
			if (inCheck(pos, pos.side === RED ? BLACK : RED)) { pos.unmakeMove(); continue; }
			legal++;
			ctx.hashes.push(pos.hash);

			var score;
			if (legal === 1) {
				score = -negamax(ctx, depth - 1, -beta, -alpha, ply + 1);
			} else {
				score = -negamax(ctx, depth - 1, -alpha - 1, -alpha, ply + 1);
				if (score > alpha && score < beta) score = -negamax(ctx, depth - 1, -beta, -alpha, ply + 1);
			}
			ctx.hashes.pop();
			pos.unmakeMove();
			if (ctx.stop) return bestScore > -INF ? bestScore : 0;

			if (score > bestScore) { bestScore = score; bestMove = mv; }
			if (score > alpha) {
				alpha = score;
				ctx.pvMove = mv;
			}
			if (alpha >= beta) {
				if (pos.bd[mv % 100] === 0) {
					killers[ply * 2 + 1] = killers[ply * 2];
					killers[ply * 2] = mv;
					ctx.history[mv] = (ctx.history[mv] | 0) + depth * depth;
				}
				storeTt(pos.hash, depth, beta, 1, mv, ply);
				return beta;
			}
		}

		if (legal === 0) return -MATE + ply;

		storeTt(pos.hash, depth, alpha, alpha > alphaOrig ? 0 : 2, bestMove, ply);
		return alpha;
	}

	function think(pos, options) {
		var cfg = options || {};
		var maxDepth = cfg.maxDepth || 5;
		var timeMs = cfg.timeMs || 800;
		var t0 = (global.performance && performance.now) ? performance.now() : Date.now();
		var deadline = t0 + timeMs;

		var book = bookMove(pos);
		if (book >= 0) {
			return { move: book, score: 0, depth: 0, nodes: 0, time: Math.round(((global.performance && performance.now) ? performance.now() : Date.now()) - t0), book: true };
		}

		var ctx = {
			pos: pos,
			nodes: 0,
			stop: false,
			deadline: deadline,
			buf: new Int32Array(MOVE_CAP * 80),
			killers: new Int32Array(160),
			history: new Int32Array(9000),
			hashes: [],
			now: function () { return (global.performance && performance.now) ? performance.now() : Date.now(); }
		};
		searchCtx = ctx;

		// 根节点走法
		var rootBuf = new Int32Array(256);
		var n = genMoves(pos, rootBuf, 0, false);
		var roots = [];
		for (var i = 0; i < n; i++) {
			pos.makeMove(rootBuf[i]);
			if (!inCheck(pos, pos.side === RED ? BLACK : RED)) roots.push(rootBuf[i]);
			pos.unmakeMove();
		}
		if (roots.length === 0) return { move: 0, score: -MATE, depth: 0, nodes: 0, time: 0 };

		// 棋例规避：调用方可以把「走了会因长将/长捉等判负」的着法列进来；
		// 只有当还有别的选择时才排除，免得无路可走时反而返回 0。
		var avoid = cfg.avoid || [];
		if (avoid.length) {
			var filtered = roots.filter(function (m) { return avoid.indexOf(m) < 0; });
			if (filtered.length) roots = filtered;
		}

		var bestMove = roots[0];
		var bestScore = 0;
		var depthDone = 0;

		for (var d = 1; d <= maxDepth; d++) {
			var alpha = -INF, beta = INF;
			var localBest = 0, localScore = -INF;
			var ordered = roots.slice().sort(function (a, b) {
				return scoreMove(pos, b, bestMove, [0, 0], ctx.history) - scoreMove(pos, a, bestMove, [0, 0], ctx.history);
			});
			for (var k = 0; k < ordered.length; k++) {
				var mv = ordered[k];
				pos.makeMove(mv);
				ctx.hashes.push(pos.hash);
				var sc = -negamax(ctx, d - 1, -beta, -alpha, 1);
				ctx.hashes.pop();
				pos.unmakeMove();
				if (ctx.stop) break;
				if (sc > localScore) { localScore = sc; localBest = mv; }
				if (sc > alpha) alpha = sc;
			}
			if (ctx.stop) break;
			if (localBest !== 0) { bestMove = localBest; bestScore = localScore; depthDone = d; }
			if (bestScore > MATE - 1000) break;
			var now = ctx.now();
			if (now > deadline) break;
		}

		return {
			move: bestMove,
			score: bestScore,
			depth: depthDone,
			nodes: ctx.nodes,
			time: Math.round(ctx.now() - t0)
		};
	}

	/* ============================ 记谱 ============================ */

	function moveToChinese(pos, mv) {
		var from = (mv / 100) | 0, to = mv % 100;
		var piece = pos.bd[from];
		var side = sideOf(piece);
		var t = typeOf(piece);
		var fx = from % 9, fy = (from / 9) | 0;
		var tx = to % 9, ty = (to / 9) | 0;

		var name = PIECE_CHAR[side][t];
		var prefix = "";

		// 同一路有两个同种棋子时用 前/后
		if (t !== K && t !== A && t !== B) {
			var sameFile = [];
			for (var y = 0; y < 10; y++) {
				var q = pos.bd[y * 9 + fx];
				if (q !== 0 && sideOf(q) === side && typeOf(q) === t) sameFile.push(y);
			}
			if (sameFile.length === 2) {
				var front = side === RED ? Math.max(sameFile[0], sameFile[1]) : Math.min(sameFile[0], sameFile[1]);
				prefix = fy === front ? "前" : "后";
			}
		}

		var fileNum = side === RED ? FILE_NUM_RED[fx] : FILE_NUM_BLK[fx];
		var destFile = side === RED ? FILE_NUM_RED[tx] : FILE_NUM_BLK[tx];

		var action;
		if (fy === ty) {
			action = "平" + destFile;
		} else {
			var forward = side === RED ? ty > fy : ty < fy;
			var verb = forward ? "进" : "退";
			var amount;
			if (t === N || t === A || t === B) amount = destFile;
			else amount = side === RED ? NUM_RED[Math.abs(ty - fy)] : String(Math.abs(ty - fy));
			action = verb + amount;
		}
		return prefix + name + fileNum + action;
	}

	/* ============================ 对外接口 ============================ */

	function perft(pos, depth) {
		if (depth === 0) return 1;
		var buf = new Int32Array(256);
		var n = genMoves(pos, buf, 0, false);
		var total = 0;
		for (var i = 0; i < n; i++) {
			pos.makeMove(buf[i]);
			if (!inCheck(pos, pos.side === RED ? BLACK : RED)) total += perft(pos, depth - 1);
			pos.unmakeMove();
		}
		return total;
	}

	global.XQ = {
		Position: Position,
		genMoves: genMoves,
		legalMoves: legalMoves,
		makeMove: function (pos, mv) { return pos.makeMove(mv); },
		unmakeMove: function (pos) { return pos.unmakeMove(); },
		inCheck: inCheck,
		evaluate: evaluate,
		think: think,
		perft: perft,
		moveToChinese: moveToChinese,
		constants: { K: K, A: A, B: B, N: N, R: R, C: C, P: P, RED: RED, BLACK: BLACK, VAL: VAL, PIECE_CHAR: PIECE_CHAR }
	};
})(typeof window !== "undefined" ? window : globalThis);
