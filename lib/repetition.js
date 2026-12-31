/**
 * 中国象棋「棋例」裁定（重复局面判定）。
 *
 * 依据《象棋竞赛规则（2020 版）》第六章：
 *   第 24 条 术语解释：将 / 杀 / 捉 / 兑 / 献 / 拦 / 跟 / 闲；长将、长杀、长捉、长兑。
 *   第 25 条 棋例总纲：单方长将立即判负；双方允许着法不变作和；一方禁止一方允许，
 *                      禁止方变着（本程序按“不变判负”处理）。
 *   第 26 条 棋例通则：帅(将)、兵(卒)本身长捉按闲；兑献兼捉从重判捉；双方均为
 *                      禁止着法时，按 26.9 条区分（本程序对无法细分的局面判和）。
 *
 * 说明：完整棋例要处理“有根/无根/少根、联合捉子、做根子、自毙、完整互吃”等大量
 * 细则，单机游戏无法逐图复刻。本模块实现常见类型并给出可解释的判词；无法细分的
 * 双方禁止局面按 26.9.4「双方不变作和」处理，不会再把所有重复局面一概判和。
 *
 * 依赖 engine.js 暴露的全局 XQ（Position / legalMoves / inCheck / constants）。
 */
(function (global) {
	"use strict";

	var XQ = global.XQ;
	if (!XQ) throw new Error("repetition.js 需要先加载 engine.js");

	var K = XQ.constants.K, P = XQ.constants.P;
	var VAL = XQ.constants.VAL;
	var PIECE_CHAR = XQ.constants.PIECE_CHAR;
	var RED = XQ.constants.RED, BLACK = XQ.constants.BLACK;
	var SIDE_NAME = ["红方", "黑方"];

	/**
	 * 判罚次数（可在此集中调整）：
	 *   repeatDraw  同一局面出现几次判「双方均闲」和棋（规则为 3 次）
	 *   longCheck   同一方连续将军几次判负（默认 3 次将军，且局面至少重复 2 次）
	 *   longChase   同一方连续捉子几次判负（默认 3 次捉子，且局面至少重复 2 次）
	 *   longKill    同一方连续做杀几次判负（默认 3 次做杀，且局面至少重复 2 次）
	 * 注意：只有「连续第 3 次」和「局面确实在重复」同时成立才判，避免把一次性的
	 * 连续将军/捉子误判成“长将/长捉”。
	 */
	var RULES = {
		repeatDraw: 3,
		longCheck: 3,
		longChase: 3,
		longKill: 3
	};

	function typeOf(p) { return p & 7; }
	function sideOf(p) { return p > 8 ? BLACK : RED; }

	/** 从开局重放到第 n 手（n=0 为开局）的局面。 */
	function posAt(history, n, startPos) {
		var p = startPos ? startPos.clone() : new XQ.Position();
		for (var i = 0; i < n; i++) p.makeMove(history[i].mv);
		return p;
	}

	/**
	 * 简单 SEE：走 mv 吃子后，对方最值钱的回吃子力值。
	 * 返回 { gain: 目标价值 - 回吃子价值, defended: 对方能否回吃 }。
	 * gain > 0 才算得子；defended=false 即「无根子」，defended=true 但仍有赚头为「少根子」。
	 */
	function seeInfo(pos, mv) {
		var to = mv % 100;
		var target = pos.bd[to];
		if (!target) return { gain: 0, defended: false };
		var targetVal = VAL[typeOf(target)] || 0;
		var q = pos.clone();
		q.makeMove(mv);
		var bestReply = 0;
		var replies = XQ.legalMoves(q);
		for (var i = 0; i < replies.length; i++) {
			if ((replies[i] % 100) !== to) continue;
			var v = VAL[typeOf(q.bd[(replies[i] / 100) | 0])] || 0;
			if (v > bestReply) bestReply = v;
		}
		return { gain: targetVal - bestReply, defended: bestReply > 0 };
	}

	/**
	 * 某方在局面 pos 下「下一步能吃、且吃了不亏」的目标格集合。
	 * 每项 { type, severe }：severe 对应 26.9.1 的「捉车 / 捉无根子」。
	 * 按 26.1：帅(将)、兵(卒) 自己吃子不算捉；兵(卒) 目标也不计（捉兵一般按闲）。
	 */
	function threatSquares(pos, side) {
		var p = pos.clone();
		p.side = side;
		var out = {};
		var moves = XQ.legalMoves(p);
		for (var i = 0; i < moves.length; i++) {
			var mv = moves[i];
			var from = (mv / 100) | 0, to = mv % 100;
			var target = p.bd[to];
			if (!target) continue;
			var tt = typeOf(target);
			if (tt === K || tt === P) continue;
			var at = typeOf(p.bd[from]);
			if (at === K || at === P) continue;
			var info = seeInfo(p, mv);
			if (info.gain > 0) {
				out[to] = { type: tt, severe: tt === XQ.constants.R || !info.defended };
			}
		}
		return out;
	}

	/** 走完这步后，走子方是否能在下一着直接将死对方（“杀”的常见形态）。 */
	function hasMateThreat(after, mover) {
		var p = after.clone();
		p.side = mover;
		var moves = XQ.legalMoves(p);
		for (var i = 0; i < moves.length; i++) {
			p.makeMove(moves[i]);
			var mate = XQ.inCheck(p, p.side) && XQ.legalMoves(p).length === 0;
			p.unmakeMove();
			if (mate) return true;
		}
		return false;
	}

	/**
	 * 给第 idx 手分类：将 / 杀 / 捉 / 闲。
	 * 从重原则（26.4）：将 > 杀 > 捉 > 闲。
	 */
	function classifyMove(history, idx, startPos) {
		var before = posAt(history, idx, startPos);
		var rec = history[idx];
		var after = before.clone();
		after.makeMove(rec.mv);
		var mover = rec.side;

		var check = XQ.inCheck(after, after.side);
		if (check) return { kind: "将", targets: [] };

		var kill = hasMateThreat(after, mover);
		if (kill) return { kind: "杀", targets: [] };

		var beforeThreats = threatSquares(before, mover);
		var afterThreats = threatSquares(after, mover);
		var targets = [];
		for (var sq in afterThreats) {
			if (beforeThreats[sq] === undefined) targets.push(afterThreats[sq]);
		}
		if (targets.length) return { kind: "捉", targets: targets };

		return { kind: "闲", targets: [] };
	}

	function unique(arr) {
		var out = [];
		for (var i = 0; i < arr.length; i++) if (out.indexOf(arr[i]) < 0) out.push(arr[i]);
		return out;
	}

	function pieceNames(targets) {
		var names = [];
		for (var i = 0; i < targets.length; i++) {
			var t = targets[i] && targets[i].type;
			names.push(PIECE_CHAR[0][t] || "子");
		}
		return unique(names).join("、");
	}

	function hasSevereChase(targets) {
		for (var i = 0; i < targets.length; i++) if (targets[i].severe) return true;
		return false;
	}

	/** 一方的循环着法统计。 */
	function analyzeSide(history, from, to, side, startPos) {
		var cats = [];
		for (var i = from; i < to; i++) {
			if (history[i].side !== side) continue;
			cats.push(classifyMove(history, i, startPos));
		}
		var allCheck = cats.length > 0 && cats.every(function (c) { return c.kind === "将"; });
		var allKill = cats.length > 0 && cats.every(function (c) { return c.kind === "杀"; });
		var allChase = cats.length > 0 && cats.every(function (c) { return c.kind === "捉"; });
		var allAttack = cats.length > 0 && cats.every(function (c) { return c.kind !== "闲"; });
		var hasCheck = cats.some(function (c) { return c.kind === "将"; });
		var hasKill = cats.some(function (c) { return c.kind === "杀"; });
		var hasChase = cats.some(function (c) { return c.kind === "捉"; });
		var targets = [];
		var severeChase = false;
		for (var j = 0; j < cats.length; j++) {
			targets = targets.concat(cats[j].targets);
			if (hasSevereChase(cats[j].targets)) severeChase = true;
		}
		// 26.9.1 的「须变着」类型：长杀、一将一杀、捉车/捉无根子（含一将一捉、一杀一捉）。
		var severe = allKill || (hasKill && hasCheck) || (hasChase && severeChase);
		return {
			cats: cats,
			allCheck: allCheck,
			allKill: allKill,
			allChase: allChase,
			allAttack: allAttack,
			hasCheck: hasCheck,
			hasKill: hasKill,
			hasChase: hasChase,
			severe: severe,
			targets: targets
		};
	}

	function label(stats) {
		if (stats.allCheck) return "长将";
		if (stats.allKill) return "长杀";
		if (stats.allChase) {
			var nm = pieceNames(stats.targets);
			var kind = "长捉";
			if (nm.indexOf("车") >= 0) kind = "长捉车";
			else if (stats.severe) kind = "长捉无根子";
			return nm ? kind + "（" + nm + "）" : kind;
		}
		var kinds = unique(stats.cats.map(function (c) { return c.kind; }));
		if (kinds.length === 2) {
			if (kinds.indexOf("将") >= 0 && kinds.indexOf("杀") >= 0) return "一将一杀";
			if (kinds.indexOf("将") >= 0 && kinds.indexOf("捉") >= 0) return "一将一捉";
			if (kinds.indexOf("杀") >= 0 && kinds.indexOf("捉") >= 0) return "一杀一捉";
		}
		return "长打";
	}

	/** 当前局面在历史中出现过几次（含开局位置与当前局面）。 */
	function occurrenceInfo(history, startPos) {
		var p = startPos ? startPos.clone() : new XQ.Position();
		var hashes = [p.hash];
		for (var i = 0; i < history.length; i++) {
			p.makeMove(history[i].mv);
			hashes.push(p.hash);
		}
		var current = hashes.length - 1;
		var indices = [];
		for (var k = 0; k <= current; k++) if (hashes[k] === hashes[current]) indices.push(k);
		return { count: indices.length, indices: indices, current: current, hashes: hashes };
	}

	/**
	 * 某一方最近连续走了几步同一种禁止着法（将/杀/捉）。
	 * 只数该方自己的着法，中间夹着的对方应着不打断“连续”。
	 */
	function streakInfo(history, side, startPos, max) {
		max = max || 8;
		var kind = null, count = 0;
		for (var i = history.length - 1; i >= 0 && count < max; i--) {
			if (history[i].side !== side) continue;
			var c = classifyMove(history, i, startPos);
			if (c.kind === "闲") break;
			if (kind === null) kind = c.kind;
			else if (c.kind !== kind) break;
			count++;
		}
		return { kind: kind, count: count };
	}

	/**
	 * 对当前 history 做棋例裁定。
	 * - 长将/长捉/长杀：连续第 N 次且局面至少重复 2 次即判负（N 见 RULES）。
	 * - 双方均闲：同一局面第 3 次出现判和。
	 * 不满足条件返回 null。
	 *
	 * @returns {{loser: number|null, reason: string, cycleStart: number, red: object, black: object}|null}
	 *   loser = RED / BLACK；null 表示作和。
	 */
	function judge(history, startPos) {
		if (!history || history.length < 4) return null;

		var occ = occurrenceInfo(history, startPos);

		// 先按“连续次数”判：同一方连续第 N 次将军/做杀/捉子，且局面已出现至少 2 次，
		// 已构成循环即判负（N 见 RULES）。这样第 3 次长将就会终止，不必等到第 3 个完整循环。
		if (occ.count >= 2) {
			var rs = streakInfo(history, RED, startPos);
			var bs = streakInfo(history, BLACK, startPos);
			function streakCause(s) {
				if (!s.kind || s.kind === "闲") return null;
				var limit = s.kind === "将" ? RULES.longCheck : (s.kind === "杀" ? RULES.longKill : RULES.longChase);
				if (s.count < limit) return null;
				var word = s.kind === "将" ? "长将" : (s.kind === "杀" ? "长杀" : "长捉");
				return { word: word, text: "连续 " + s.count + " 次" + (s.kind === "将" ? "将军" : (s.kind === "杀" ? "做杀" : "捉子")) + "（" + word + "）" };
			}
			var rc = streakCause(rs), bc = streakCause(bs);
			if (rc && bc) {
				return { loser: null, reason: "双方均连续长打（" + rc.word + " 对 " + bc.word + "），不变作和", count: occ.count, cycleStart: occ.current, red: null, black: null };
			}
			if (rc) return { loser: RED, reason: rc.text, count: occ.count, cycleStart: occ.current, red: null, black: null };
			if (bc) return { loser: BLACK, reason: bc.text, count: occ.count, cycleStart: occ.current, red: null, black: null };
		}

		// 第 24.9～24.11 条：长将/长杀/长捉都是“形成循环达三次”，即同一局面第 3 次出现时也判。
		if (occ.count < RULES.repeatDraw) return null;

		var p1 = occ.indices[occ.indices.length - 3];
		var p2 = occ.indices[occ.indices.length - 2];
		// 分析最近一个完整循环：[p2, current)
		var from = p2, to = occ.current;

		var red = analyzeSide(history, from, to, RED, startPos);
		var black = analyzeSide(history, from, to, BLACK, startPos);
		var repSuffix = "（同一局面第 " + occ.count + " 次出现）";

		// 25.1：任何情况下不允许单方面长将；23.5.1 单方长将立即判负。
		if (red.allCheck && !black.allCheck) {
			return { loser: RED, reason: "长将" + repSuffix, count: occ.count, cycleStart: from, red: red, black: black };
		}
		if (black.allCheck && !red.allCheck) {
			return { loser: BLACK, reason: "长将" + repSuffix, count: occ.count, cycleStart: from, red: red, black: black };
		}
		if (red.allCheck && black.allCheck) {
			return { loser: null, reason: "双方长将" + repSuffix, count: occ.count, cycleStart: from, red: red, black: black };
		}

		var rp = red.allAttack, bp = black.allAttack;
		if (!rp && !bp) {
			return { loser: null, reason: "双方均为允许着法（兑、献、拦、跟、闲），不变作和", count: occ.count, cycleStart: from, red: red, black: black };
		}
		if (rp && !bp) {
			return { loser: RED, reason: label(red) + repSuffix, count: occ.count, cycleStart: from, red: red, black: black };
		}
		if (!rp && bp) {
			return { loser: BLACK, reason: label(black) + repSuffix, count: occ.count, cycleStart: from, red: red, black: black };
		}

		// 26.9：双方均为禁止着法。26.9.1 列出的「须变着」类型（长杀、一将一杀、
		// 捉车、捉无根子等）只在一方出现时由该方变着；双方都有则按 26.9.4 作和。
		if (red.severe && !black.severe) {
			return { loser: RED, reason: label(red) + repSuffix, count: occ.count, cycleStart: from, red: red, black: black };
		}
		if (black.severe && !red.severe) {
			return { loser: BLACK, reason: label(black) + repSuffix, count: occ.count, cycleStart: from, red: red, black: black };
		}
		return {
			loser: null,
			reason: "双方均为禁止着法（" + label(red) + " 对 " + label(black) + "），按 26.9.4 不变作和",
			count: occ.count,
			cycleStart: from,
			red: red,
			black: black
		};
	}

	global.XQREP = {
		RULES: RULES,
		judge: judge,
		peek: function (history, startPos) {
			if (!history || !history.length) return { count: 1, limit: RULES.repeatDraw };
			var occ = occurrenceInfo(history, startPos);
			return {
				count: occ.count,
				limit: RULES.repeatDraw,
				rules: RULES,
				redStreak: streakInfo(history, RED, startPos),
				blackStreak: streakInfo(history, BLACK, startPos)
			};
		},
		classifyMove: classifyMove,
		threatSquares: threatSquares,
		hasMateThreat: hasMateThreat
	};
})(typeof window !== "undefined" ? window : globalThis);
