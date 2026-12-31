/* 中国象棋 · 前端交互（配合 engine.js 与 play.html 使用） */
(function () {
	"use strict";

	var XQ = window.XQ;
	if (!XQ) {
		document.body.innerHTML = '<p style="color:#f66;padding:20px">引擎加载失败</p>';
		return;
	}

	var RED = 0, BLACK = 1;
	var GLYPHS = {
		trad: {
			red: { 1: "帥", 2: "仕", 3: "相", 4: "傌", 5: "俥", 6: "炮", 7: "兵" },
			black: { 1: "將", 2: "士", 3: "象", 4: "馬", 5: "車", 6: "砲", 7: "卒" }
		},
		simp: {
			red: { 1: "帅", 2: "仕", 3: "相", 4: "马", 5: "车", 6: "炮", 7: "兵" },
			black: { 1: "将", 2: "士", 3: "象", 4: "马", 5: "车", 6: "炮", 7: "卒" }
		}
	};
	var glyphSet = "trad";
	function glyphOf(p) {
		var set = GLYPHS[glyphSet] || GLYPHS.trad;
		return (p & 8) !== 0 ? set.black[p & 7] : set.red[p & 7];
	}

	var LEVELS = {
		easy: { depth: 3, time: 500, name: "入门" },
		normal: { depth: 5, time: 1500, name: "业余" },
		hard: { depth: 7, time: 5500, name: "高手" }
	};

	/* ---------------- 皮肤（棋盘/棋子换肤） ---------------- */

	var SKIN_KEY = "xq.skin";
	var FONTS = {
		kai: '"KaiTi", "STKaiti", "Kaiti SC", "Songti SC", serif',
		song: '"SimSun", "Songti SC", "STSong", serif',
		hei: 'system-ui, "Microsoft YaHei", "PingFang SC", sans-serif'
	};
	var SKINS = {
		wood: { label: "木纹", boardTop: "#c9a06a", boardBottom: "#b58851", edge: "#7a5230", line: "#5b3d1e", face: "#efe3c6", red: "#c23b2e", black: "#26262e", font: "kai", ring: "double", depth: "soft", glyphs: "trad" },
		paper: { label: "宣纸", boardTop: "#efe6d3", boardBottom: "#e0d2b2", edge: "#bda57a", line: "#7c6647", face: "#fffdf6", red: "#9e2b22", black: "#2a2a30", font: "kai", ring: "double", depth: "soft", glyphs: "trad" },
		celadon: { label: "青瓷", boardTop: "#cfe0da", boardBottom: "#a9c6bf", edge: "#5d7f78", line: "#365a52", face: "#f8fcfa", red: "#a33a30", black: "#223034", font: "song", ring: "double", depth: "soft", glyphs: "trad" },
		jade: { label: "墨玉", boardTop: "#2b2f36", boardBottom: "#20242a", edge: "#4a5160", line: "#8b93a3", face: "#dfe3ea", red: "#d94b3e", black: "#1f232b", font: "kai", ring: "double", depth: "flat", glyphs: "trad" },
		night: { label: "夜战", boardTop: "#1a1f27", boardBottom: "#12161d", edge: "#3a4150", line: "#6b7280", face: "#11151b", red: "#ff6b6b", black: "#c9d1d9", font: "hei", ring: "double", depth: "flat", glyphs: "simp" },
		ivory: { label: "象牙", boardTop: "#f2e6c8", boardBottom: "#e6d3a8", edge: "#c2a878", line: "#8a6a43", face: "#fffaf0", red: "#b52d24", black: "#2b2b33", font: "kai", ring: "single", depth: "soft", glyphs: "trad" }
	};

	function cloneSkin(o) { return JSON.parse(JSON.stringify(o)); }

	function loadSkin() {
		try {
			var raw = localStorage.getItem(SKIN_KEY);
			if (raw) {
				var s = JSON.parse(raw);
				if (s && typeof s === "object") {
					var base = cloneSkin(SKINS[s.preset] || SKINS.wood);
					for (var k in base) {
						if (k !== "label" && typeof s[k] === "string") base[k] = s[k];
					}
					base.preset = s.preset || "wood";
					return base;
				}
			}
		} catch (e) { /* 无痕模式下忽略 */ }
		var w = cloneSkin(SKINS.wood);
		w.preset = "wood";
		return w;
	}

	function saveSkin() {
		try { localStorage.setItem(SKIN_KEY, JSON.stringify(skin)); } catch (e) {}
	}

	function hexToRgb(hex) {
		var c = String(hex || "").replace("#", "");
		if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
		if (c.length !== 6) return [0, 0, 0];
		return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)];
	}

	function h2(v) { var s = Math.max(0, Math.min(255, Math.round(v))).toString(16); return s.length < 2 ? "0" + s : s; }

	/** amt>0 向白提亮，amt<0 向黑压暗 */
	function shade(hex, amt) {
		var c = hexToRgb(hex), t = amt > 0 ? 255 : 0, p = Math.abs(amt);
		return "#" + h2(c[0] + (t - c[0]) * p) + h2(c[1] + (t - c[1]) * p) + h2(c[2] + (t - c[2]) * p);
	}

	function rgba(hex, a) {
		var c = hexToRgb(hex);
		return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")";
	}

	var skin = loadSkin();

	function applySkin() {
		var root = document.documentElement;
		root.style.setProperty("--board-top", skin.boardTop);
		root.style.setProperty("--board-bottom", skin.boardBottom);
		root.style.setProperty("--board-edge", skin.edge);
		root.style.setProperty("--board-line", skin.line);
		root.style.setProperty("--piece-face", skin.face);
		root.style.setProperty("--piece-hi", skin.depth === "flat" ? skin.face : shade(skin.face, 0.35));
		root.style.setProperty("--piece-shade", skin.depth === "flat" ? skin.face : shade(skin.face, -0.10));
		root.style.setProperty("--ring-red", skin.red);
		root.style.setProperty("--ink-red", shade(skin.red, -0.12));
		root.style.setProperty("--ring-black", skin.black);
		root.style.setProperty("--ink-black", shade(skin.black, -0.05));
		root.style.setProperty("--piece-font", FONTS[skin.font] || FONTS.kai);
		root.style.setProperty("--river-color", rgba(skin.line, 0.85));
		root.style.setProperty("--last-color", rgba(skin.line, 0.28));
		if (boardEl) {
			boardEl.classList.toggle("ring-single", skin.ring === "single");
			boardEl.classList.toggle("flat", skin.depth === "flat");
		}
		if (stBoard) {
			stBoard.classList.toggle("ring-single", skin.ring === "single");
			stBoard.classList.toggle("flat", skin.depth === "flat");
		}
		if (glyphSet !== skin.glyphs) {
			glyphSet = skin.glyphs;
			if (pos) renderPieces();
			if (st && st.rec && stBoard && !document.getElementById("study").hidden) stRenderBoard();
		}
		updateSkinChips();
	}

	var SKIN_FIELDS = [
		["skBoardTop", "boardTop"], ["skBoardBottom", "boardBottom"], ["skEdge", "edge"], ["skLine", "line"],
		["skFace", "face"], ["skRed", "red"], ["skBlack", "black"]
	];

	function updateSkinChips() {
		var box = document.getElementById("skPresets");
		if (!box) return;
		Array.prototype.forEach.call(box.children, function (b) {
			b.classList.toggle("on", b.dataset.skin === skin.preset);
		});
	}

	function syncSkinInputs() {
		SKIN_FIELDS.forEach(function (f) {
			var el = document.getElementById(f[0]);
			if (el) el.value = skin[f[1]];
		});
		[["skFont", "font"], ["skRing", "ring"], ["skDepth", "depth"], ["skGlyphs", "glyphs"]].forEach(function (f) {
			var el = document.getElementById(f[0]);
			if (el) el.value = skin[f[1]];
		});
	}

	function openSkin() {
		syncSkinInputs();
		document.getElementById("skinPanel").hidden = false;
		document.getElementById("skinScrim").hidden = false;
		updateSkinChips();
	}

	function closeSkin() {
		document.getElementById("skinPanel").hidden = true;
		document.getElementById("skinScrim").hidden = true;
	}

	function initSkinPanel() {
		var box = document.getElementById("skPresets");
		Object.keys(SKINS).forEach(function (id) {
			var s = SKINS[id];
			var b = document.createElement("button");
			b.className = "sk-chip";
			b.dataset.skin = id;
			var sw = "radial-gradient(circle at 50% 50%, " + s.face + " 0 5px, transparent 5.5px), linear-gradient(180deg," + s.boardTop + "," + s.boardBottom + ")";
			b.innerHTML = '<i style="background:' + sw + '"></i>' + s.label;
			b.addEventListener("click", function () {
				skin = cloneSkin(s);
				skin.preset = id;
				applySkin();
				syncSkinInputs();
				saveSkin();
			});
			box.appendChild(b);
		});

		document.getElementById("skin").addEventListener("click", openSkin);
		document.getElementById("skClose").addEventListener("click", closeSkin);
		document.getElementById("skDone").addEventListener("click", closeSkin);
		document.getElementById("skinScrim").addEventListener("click", closeSkin);
		document.getElementById("skReset").addEventListener("click", function () {
			skin = cloneSkin(SKINS.wood);
			skin.preset = "wood";
			applySkin();
			syncSkinInputs();
			saveSkin();
		});

		SKIN_FIELDS.forEach(function (f) {
			var el = document.getElementById(f[0]);
			el.addEventListener("input", function () {
				skin[f[1]] = el.value;
				skin.preset = "custom";
				applySkin();
				saveSkin();
			});
		});
		[["skFont", "font"], ["skRing", "ring"], ["skDepth", "depth"], ["skGlyphs", "glyphs"]].forEach(function (f) {
			var el = document.getElementById(f[0]);
			el.addEventListener("change", function () {
				skin[f[1]] = el.value;
				skin.preset = "custom";
				applySkin();
				saveSkin();
			});
		});
	}

	var boardEl = document.getElementById("board");
	var wrapEl = document.getElementById("boardWrap");
	var turnEl = document.getElementById("turn");
	var statusEl = document.getElementById("status");
	var resultBanner = document.getElementById("resultBanner");
	var thinkEl = document.getElementById("think");
	var movesEl = document.getElementById("moves");
	var levelEl = document.getElementById("level");
	var sideEl = document.getElementById("side");
	var undoBtn = document.getElementById("undo");
	var newBtn = document.getElementById("new");
	var hintBtn = document.getElementById("hint");
	var copyBtn = document.getElementById("copy");
	var takenRedEl = document.getElementById("takenRed");
	var takenBlackEl = document.getElementById("takenBlack");
	var resignBtn = document.getElementById("resign");
	var drawBtn = document.getElementById("draw");
	var reviewBar = document.getElementById("reviewBar");
	var rvLabel = document.getElementById("rvLabel");
	var reviewBtn = document.getElementById("reviewBtn");
	var optCoordEl = document.getElementById("optCoord");
	var optSoundEl = document.getElementById("optSound");
	var optAnimEl = document.getElementById("optAnim");

	var startPos = new XQ.Position();
	var pos = startPos.clone();
	var START_HASH = startPos.hash;
	var history = []; // { mv, text, side, cap, capPiece, hash }
	var restored = false;

	/* ---------------- 进度保存 ---------------- */
	function persist() {
		try {
			if (!history.length) localStorage.removeItem("xq.game");
			else localStorage.setItem("xq.game", JSON.stringify({ moves: history.map(function (h) { return h.mv; }), ts: Date.now() }));
		} catch (e) { /* 忽略 */ }
	}

	function restoreGame() {
		var raw = null;
		try { raw = localStorage.getItem("xq.game"); } catch (e) { return; }
		if (!raw) return;
		var g;
		try { g = JSON.parse(raw); } catch (e) { return; }
		if (!g || !Array.isArray(g.moves) || !g.moves.length || g.moves.length > 800) return;
		var p = new XQ.Position();
		var hs = [];
		for (var i = 0; i < g.moves.length; i++) {
			var mv = g.moves[i] | 0;
			if (XQ.legalMoves(p).indexOf(mv) < 0) return; // 存档不合法就放弃
			var capPiece = p.bd[mv % 100];
			var text = XQ.moveToChinese(p, mv);
			var side = p.side;
			p.makeMove(mv);
			hs.push({ mv: mv, text: text, cap: capPiece !== 0, capPiece: capPiece, hash: p.hash, side: side });
		}
		pos = p;
		startPos = new XQ.Position();
		START_HASH = startPos.hash;
		history = hs;
		restored = hs.length > 0;
	}
	var selected = -1;
	var targets = [];
	var hintMv = -1;
	var busy = false;
	var gen = 0; // 对局代号：新局后忽略旧 worker 的回包
	var over = false;
	var worker = null;
	var workerReady = false;

	// 复盘 / 辅助设置
	var reviewing = false;
	var reviewPly = -1;
	var lastResult = null;
	var animMs = 110;
	var showCoords = false;
	var soundOn = true;
	var actx = null;

	// 玩家执哪一边；执黑时棋盘旋转 180°，黑子在下
	var humanSide = RED;
	var flip = false;

	// 屏幕坐标：坐标轴随执子方转。执红时红方在下（y=0 在底行、x=0 在左列）；
	// 执黑时整体旋转 180°，黑方在下。
	function dispX(x) { return flip ? 8 - x : x; }
	function dispY(y) { return flip ? y : 9 - y; }

	/* ---------------- 辅助：音效 / 动画 / 坐标 ---------------- */

	function playSound(kind) {
		if (!soundOn) return;
		try {
			if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
			if (actx.state === "suspended") actx.resume();
			var t = actx.currentTime;
			function tone(freq, dur, delay, type, vol) {
				var o = actx.createOscillator(), g = actx.createGain();
				o.type = type || "sine";
				o.frequency.value = freq;
				g.gain.setValueAtTime(0.0001, t + delay);
				g.gain.linearRampToValueAtTime(vol || 0.05, t + delay + 0.008);
				g.gain.exponentialRampToValueAtTime(0.0001, t + delay + dur);
				o.connect(g);
				g.connect(actx.destination);
				o.start(t + delay);
				o.stop(t + delay + dur + 0.03);
			}
			if (kind === "move") tone(640, 0.06, 0, "triangle", 0.05);
			else if (kind === "capture") { tone(320, 0.07, 0, "square", 0.035); tone(190, 0.11, 0.045, "sine", 0.05); }
			else if (kind === "check") { tone(880, 0.07, 0, "sine", 0.045); tone(1180, 0.10, 0.07, "sine", 0.04); }
			else if (kind === "win") { [523, 659, 784].forEach(function (f, i) { tone(f, 0.15, i * 0.10, "sine", 0.05); }); }
			else if (kind === "lose") { [392, 330, 262].forEach(function (f, i) { tone(f, 0.16, i * 0.11, "sine", 0.045); }); }
		} catch (e) { /* 音频不可用就静音 */ }
	}

	function animateMove(fromSq, toSq, ms) {
		if (!ms || !boardEl) return;
		var el = boardEl.querySelector('.piece[data-sq="' + toSq + '"]');
		if (!el) return;
		var r = boardEl.getBoundingClientRect();
		if (!r.width) return;
		var fx = dispX(fromSq % 9), fy = dispY((fromSq / 9) | 0);
		var tx = dispX(toSq % 9), ty = dispY((toSq / 9) | 0);
		var dx = (fx - tx) * (r.width / 9);
		var dy = (fy - ty) * (r.height / 10);
		el.style.transition = "none";
		el.style.transform = "translate(-50%,-50%) translate(" + dx + "px," + dy + "px)";
		void el.offsetWidth;
		el.style.transition = "transform " + ms + "ms cubic-bezier(.2,.8,.2,1)";
		el.style.transform = "translate(-50%,-50%)";
		setTimeout(function () { el.style.transition = ""; }, ms + 60);
	}

	function renderCoords() {
		if (!boardEl) return;
		Array.prototype.forEach.call(boardEl.querySelectorAll(".coord"), function (n) { n.remove(); });
		if (!showCoords) return;
		var redFile = ["九", "八", "七", "六", "五", "四", "三", "二", "一"];
		for (var x = 0; x < 9; x++) {
			var top = document.createElement("div");
			var bot = document.createElement("div");
			top.className = "coord";
			bot.className = "coord";
			top.style.left = bot.style.left = ((x + 0.5) / 9) * 100 + "%";
			top.style.top = "2.4%";
			bot.style.top = "97.6%";
			top.textContent = flip ? redFile[x] : String(x + 1);
			bot.textContent = flip ? String(9 - x) : redFile[x];
			boardEl.appendChild(top);
			boardEl.appendChild(bot);
		}
	}

	/** 红方为正的子力差（不含将帅） */
	function materialBalance() {
		var s = 0;
		for (var i = 0; i < 90; i++) {
			var c = pos.bd[i];
			if (!c) continue;
			var v = XQ.constants.VAL[c & 7] || 0;
			if ((c & 8) === 0) s += v;
			else s -= v;
		}
		return s;
	}

	function posAt(n) {
		var p = new XQ.Position();
		for (var i = 0; i < n && i < history.length; i++) p.makeMove(history[i].mv);
		return p;
	}

	/* ---------------- 棋盘绘制 ---------------- */

	function drawBoardBackgroundInto(el) {
		var w = 900, h = 1000;
		var pad = 50, cw = 100, ch = 100;
		var parts = [];
		var x0 = pad, x1 = w - pad, y0 = pad, y1 = h - pad;

		for (var y = 0; y <= 9; y++) {
			var yy = y0 + y * ch;
			parts.push('<line x1="' + x0 + '" y1="' + yy + '" x2="' + x1 + '" y2="' + yy + '"/>');
		}
		for (var x = 0; x <= 8; x++) {
			var xx = x0 + x * cw;
			if (x === 0 || x === 8) {
				parts.push('<line x1="' + xx + '" y1="' + y0 + '" x2="' + xx + '" y2="' + y1 + '"/>');
			} else {
				parts.push('<line x1="' + xx + '" y1="' + y0 + '" x2="' + xx + '" y2="' + (y0 + 4 * ch) + '"/>');
				parts.push('<line x1="' + xx + '" y1="' + (y0 + 5 * ch) + '" x2="' + xx + '" y2="' + y1 + '"/>');
			}
		}
		// 九宫斜线
		parts.push('<line x1="' + (x0 + 3 * cw) + '" y1="' + y0 + '" x2="' + (x0 + 5 * cw) + '" y2="' + (y0 + 2 * ch) + '"/>');
		parts.push('<line x1="' + (x0 + 5 * cw) + '" y1="' + y0 + '" x2="' + (x0 + 3 * cw) + '" y2="' + (y0 + 2 * ch) + '"/>');
		parts.push('<line x1="' + (x0 + 3 * cw) + '" y1="' + (y0 + 7 * ch) + '" x2="' + (x0 + 5 * cw) + '" y2="' + (y0 + 9 * ch) + '"/>');
		parts.push('<line x1="' + (x0 + 5 * cw) + '" y1="' + (y0 + 7 * ch) + '" x2="' + (x0 + 3 * cw) + '" y2="' + (y0 + 9 * ch) + '"/>');

		// 炮位 / 兵位的小角标（贴边的角自动省略）
		var marks = [[1, 2], [7, 2], [1, 7], [7, 7], [0, 3], [2, 3], [4, 3], [6, 3], [8, 3], [0, 6], [2, 6], [4, 6], [6, 6], [8, 6]];
		var gap = 8, len = 12;
		marks.forEach(function (p) {
			var mx = x0 + p[0] * cw, my = y0 + p[1] * ch;
			[[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (s) {
				if ((p[0] === 0 && s[0] < 0) || (p[0] === 8 && s[0] > 0)) return;
				var cx = mx + s[0] * gap, cy = my + s[1] * gap;
				parts.push('<path d="M ' + cx + ' ' + (cy + s[1] * len) + ' L ' + cx + ' ' + cy + ' L ' + (cx + s[0] * len) + ' ' + cy + '"/>');
			});
		});

		var svg =
			'<svg class="grid" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none">' +
			'<g stroke-width="2" stroke-linecap="round" fill="none" opacity="0.9">' +
			parts.join("") +
			"</g></svg>";
		var host = el || boardEl;
		host.insertAdjacentHTML("afterbegin", svg);
		// 楚河汉界
		var river = document.createElement("div");
		river.className = "river";
		river.innerHTML = "<span>楚 河</span><span>汉 界</span>";
		host.appendChild(river);
	}

	function drawBoardBackground() { drawBoardBackgroundInto(boardEl); }

	function cellSize() {
		var r = boardEl.getBoundingClientRect();
		return { cw: (r.width * 0.9) / 9, ch: (r.height * 0.9) / 10, w: r.width, h: r.height };
	}

	/** 按容器可用空间定棋盘尺寸：宽高比 9:10，取能放下的最大者 */
	function layoutBoard() {
		var wrap = wrapEl.getBoundingClientRect();
		if (!wrap.width || !wrap.height) return;
		var w = Math.min(wrap.width, (wrap.height * 9) / 10);
		w = Math.max(200, Math.floor(w));
		boardEl.style.width = w + "px";
		boardEl.style.height = Math.round((w * 10) / 9) + "px";
	}

	function renderPieces() {
		var cs = cellSize();
		boardEl.querySelectorAll(".piece").forEach(function (n) { n.remove(); });
		for (var sq = 0; sq < 90; sq++) {
			var p = pos.bd[sq];
			if (!p) continue;
			var x = sq % 9, y = (sq / 9) | 0;
			var el = document.createElement("div");
			var black = (p & 8) !== 0;
			el.className = "piece " + (black ? "black" : "red");
			el.textContent = glyphOf(p);
			el.style.left = ((dispX(x) + 0.5) / 9) * 100 + "%";
			el.style.top = ((dispY(y) + 0.5) / 10) * 100 + "%";
			el.style.width = cs.cw * 0.86 + "px";
			el.style.height = cs.cw * 0.86 + "px";
			el.style.fontSize = cs.cw * 0.52 + "px";
			el.dataset.sq = sq;
			boardEl.appendChild(el);
		}
		renderCoords();
	}

	function renderMarks() {
		boardEl.querySelectorAll(".dot,.sel,.last,.lastRing,.hint,.chk").forEach(function (n) { n.remove(); });
		var cs = cellSize();

		function put(cls, sq) {
			var x = sq % 9, y = (sq / 9) | 0;
			var d = document.createElement("div");
			d.className = cls;
			d.style.left = ((dispX(x) + 0.5) / 9) * 100 + "%";
			d.style.top = ((dispY(y) + 0.5) / 10) * 100 + "%";
			if (cls === "dot") {
				var sz = Math.max(8, cs.cw * 0.26);
				d.style.width = sz + "px";
				d.style.height = sz + "px";
			} else {
				d.style.width = cs.cw * 0.95 + "px";
				d.style.height = cs.cw * 0.95 + "px";
			}
			boardEl.appendChild(d);
		}

		var last = reviewing ? (reviewPly > 0 ? history[reviewPly - 1] : null) : history[history.length - 1];
		if (last) {
			put("last", Math.floor(last.mv / 100));
			put("last", last.mv % 100);
			put("lastRing", Math.floor(last.mv / 100));
			put("lastRing", last.mv % 100);
		}
		if (selected >= 0) put("sel", selected);
		targets.forEach(function (t) { put("dot", t); });
		if (hintMv > 0) {
			put("hint", Math.floor(hintMv / 100));
			put("hint", hintMv % 100);
		}
		// 被将军时单独圈出老将
		if (XQ.inCheck(pos, pos.side)) {
			var kp = XQ.K | (pos.side === XQ.BLACK ? 8 : 0);
			for (var i = 0; i < 90; i++) {
				if (pos.bd[i] === kp) { put("chk", i); break; }
			}
		}
	}

	/* ---------------- 游戏流程 ---------------- */

	function applyMove(mv) {
		var from = Math.floor(mv / 100), to = mv % 100;
		var text = XQ.moveToChinese(pos, mv);
		var capPiece = pos.bd[to];
		var cap = capPiece !== 0;
		var mover = pos.side;
		pos.makeMove(mv);
		var chk = XQ.inCheck(pos, pos.side);
		var mate = chk && XQ.legalMoves(pos).length === 0;
		history.push({
			mv: mv, text: text, cap: cap, capPiece: capPiece, side: mover,
			chk: chk, mate: mate, hash: pos.hash
		});
		selected = -1;
		targets = [];
		hintMv = -1;
		renderPieces();
		renderMarks();
		renderMoveList();
		renderCaptures();
		updateStatus();
		persist();
		animateMove(from, to, animMs);
		playSound(mate ? "check" : cap ? "capture" : chk ? "check" : "move");
	}

	/** 双方已经吃掉的子 */
	function renderCaptures() {
		var byRed = [], byBlack = [];
		history.forEach(function (h) {
			if (!h.cap) return;
			var cls = (h.capPiece & 8) !== 0 ? "bk" : "rd";
			var g = glyphOf(h.capPiece);
			if (h.side === RED) byRed.push('<i class="' + cls + '">' + g + "</i>");
			else byBlack.push('<i class="' + cls + '">' + g + "</i>");
		});
		takenRedEl.innerHTML = byRed.length ? byRed.join("") : '<em>—</em>';
		takenBlackEl.innerHTML = byBlack.length ? byBlack.join("") : '<em>—</em>';
	}

	/** 从末尾往前数「未吃子」的连续着数 */
	function quietPlies() {
		var n = 0;
		for (var i = history.length - 1; i >= 0; i--) {
			if (history[i].cap) break;
			n++;
		}
		return n;
	}

	function undoMove() {
		if (busy || !history.length) return;
		if (reviewing) { exitReview(); return; }
		var last = history[history.length - 1];
		// 电脑还没应手时，只退自己那一步（AI 的开局第一步不给你退）
		if (last.side !== humanSide && history.length === 1) return;
		// 一次退回一个回合（我方 + 电脑），停在自己走棋
		var back = last.side !== humanSide && history.length >= 2 ? 2 : 1;
		for (var i = 0; i < back; i++) {
			pos.unmakeMove();
			history.pop();
		}
		over = false;
		lastResult = null;
		hideResult();
		if (reviewBtn) reviewBtn.hidden = true;
		selected = -1;
		targets = [];
		hintMv = -1;
		renderPieces();
		renderMarks();
		renderMoveList();
		renderCaptures();
		updateStatus();
		persist();
		if (pos.side !== humanSide) setTimeout(aiTurn, 120);
	}

	/* ---------------- 复盘 ---------------- */

	function enterReview() {
		if (!history.length) return;
		reviewing = true;
		reviewPly = history.length;
		over = true;
		selected = -1;
		targets = [];
		hintMv = -1;
		hideResult();
		if (reviewBar) reviewBar.hidden = false;
		if (reviewBtn) reviewBtn.hidden = true;
		pos = posAt(reviewPly);
		renderPieces();
		renderMarks();
		renderMoveList();
		renderCaptures();
		updateReviewUI();
	}

	function reviewGo(n) {
		if (!reviewing) return;
		reviewPly = Math.max(0, Math.min(history.length, n));
		pos = posAt(reviewPly);
		selected = -1;
		targets = [];
		hintMv = -1;
		renderPieces();
		renderMarks();
		renderMoveList();
		renderCaptures();
		updateReviewUI();
	}

	function updateReviewUI() {
		var h = reviewPly > 0 ? history[reviewPly - 1] : null;
		if (rvLabel) rvLabel.textContent = reviewPly + " / " + history.length + (h ? " · " + (h.side === RED ? "红" : "黑") + " " + h.text : "");
		turnEl.textContent = "复盘";
		turnEl.className = "pill";
		var bits = [];
		if (h) {
			if (h.capPiece) bits.push("吃" + pieceName(h.capPiece));
			if (h.mate) bits.push("绝杀");
			else if (h.chk) bits.push("将军");
		}
		statusEl.textContent = reviewPly === 0
			? "复盘：开局局面（共 " + history.length + " 手）"
			: "复盘：第 " + reviewPly + " 手" + (isKeyPly(reviewPly - 1) ? "（关键着）" : "") + (bits.length ? " · " + bits.join("、") : "");
	}

	function exitReview() {
		reviewing = false;
		reviewPly = -1;
		pos = posAt(history.length);
		if (reviewBar) reviewBar.hidden = true;
		renderPieces();
		renderMarks();
		renderMoveList();
		renderCaptures();
		if (lastResult) showResult(lastResult.title, lastResult.sub, true);
		else updateStatus();
	}

	function renderMoveList() {
		if (!history.length) {
			movesEl.innerHTML = '<li class="empty">' +
				(humanSide === BLACK ? "开局：电脑先走（你执黑）" : "开局：红先（你执红）") + "</li>";
			return;
		}
		var html = "";
		for (var i = 0; i < history.length; i += 2) {
			var n = i / 2 + 1;
			html += "<li><b>" + n + ".</b>" + moveSpan(i) + moveSpan(i + 1) + "</li>";
		}
		movesEl.innerHTML = html;
		var on = movesEl.querySelector(".mv.on");
		if (on && on.scrollIntoView) on.scrollIntoView({ block: "nearest" });
		else movesEl.scrollTop = movesEl.scrollHeight;
	}

	/** 关键着：吃大子、将军或将死 */
	function isKeyPly(idx) {
		var h = history[idx];
		if (!h) return false;
		if (h.mate || h.chk) return true;
		if (!h.capPiece) return false;
		return (XQ.constants.VAL[h.capPiece & 7] || 0) >= 300;
	}

	function moveSpan(i) {
		var h = history[i];
		if (!h) return "";
		var cls = "mv " + (h.side === RED ? "r" : "b");
		if (isKeyPly(i)) cls += " key";
		if (reviewing && reviewPly === i + 1) cls += " on";
		return '<span class="' + cls + '" data-ply="' + (i + 1) + '">' + h.text + "</span>";
	}

	function updateStatus() {
		var sideName = pos.side === RED ? "红方" : "黑方";
		if (!over && resultBanner) resultBanner.hidden = true;
		turnEl.textContent = over ? "对局结束" : sideName + "走棋";
		turnEl.className = "pill " + (pos.side === RED ? "red" : "black");
		boardEl.classList.remove("in-check");
		if (over) return;
		var moves = XQ.legalMoves(pos);
		if (!moves.length) {
			over = true;
			var mate = XQ.inCheck(pos, pos.side);
			var winner = pos.side === RED ? "黑方" : "红方";
			statusEl.textContent = sideName + (mate ? "被将死" : "无子可动（困毙）") + "，" + winner + "胜";
			turnEl.textContent = "对局结束";
			showResult(pos.side === humanSide ? "你输了" : "你赢了", winner + "获胜 · " + (mate ? "将死" : "困毙") + " · 共 " + history.length + " 手");
			return;
		}
		var rep = (typeof XQREP !== "undefined") ? XQREP.judge(history, startPos) : null;
		if (rep) {
			over = true;
			turnEl.textContent = "对局结束";
			if (rep.loser !== null && rep.loser !== undefined) {
				var loserName = rep.loser === RED ? "红方" : "黑方";
				statusEl.textContent = loserName + " " + rep.reason + "，判负";
				showResult(rep.loser === humanSide ? "你输了" : "你赢了", loserName + rep.reason + " · 判负 · 共 " + history.length + " 手");
			} else {
				statusEl.textContent = "重复局面：" + rep.reason;
				showResult("和棋", rep.reason + " · 共 " + history.length + " 手");
			}
			return;
		}
		var drawRepeat = (typeof XQREP !== "undefined" && XQREP.RULES) ? XQREP.RULES.repeatDraw : 5;
		if (repetitionCount() >= drawRepeat) {
			over = true;
			turnEl.textContent = "对局结束";
			statusEl.textContent = "重复局面：同一局面第 " + drawRepeat + " 次出现，双方均闲，作和";
			showResult("和棋", "同一局面第 " + drawRepeat + " 次出现 · 共 " + history.length + " 手");
			return;
		}
		if (quietPlies() >= 120) {
			over = true;
			statusEl.textContent = "六十回合无吃子，和棋";
			turnEl.textContent = "对局结束";
			showResult("和棋", "六十回合无吃子 · 共 " + history.length + " 手");
			return;
		}
		if (XQ.inCheck(pos, pos.side)) {
			statusEl.textContent = sideName + "被将军！";
			boardEl.classList.add("in-check");
		} else if (pos.side === humanSide) statusEl.textContent = "轮到你走棋（" + sideName + "）";
		else statusEl.textContent = "轮到电脑走棋（" + sideName + "）";
		if (typeof XQREP !== "undefined" && XQREP.peek) {
			var info = XQREP.peek(history, startPos);
			var rl = info.rules || {};
			function streakTip(name, s) {
				if (!s || !s.kind || s.kind === "闲") return "";
				var limit = s.kind === "将" ? rl.longCheck : (s.kind === "杀" ? rl.longKill : rl.longChase);
				if (s.count === limit - 1) {
					var word = s.kind === "将" ? "将军" : (s.kind === "杀" ? "做杀" : "捉子");
					return name + "已连续 " + s.count + " 次" + word + "，再" + word + " 1 次将判负";
				}
				return "";
			}
			var tip = streakTip("红方", info.redStreak) || streakTip("黑方", info.blackStreak);
			if (!tip && info && info.count >= info.limit - 1 && info.count < info.limit) {
				tip = "该局面已出现 " + info.count + " 次，再重复 1 次将按棋例裁决";
			}
			if (tip) statusEl.textContent += " · " + tip;
		}
	}

	/** 终局结果卡：标题 + 说明 + 复盘/再来一局 */
	function showResult(title, sub, silent) {
		lastResult = { title: title, sub: sub || "" };
		if (!resultBanner) return;
		var t = resultBanner.querySelector(".rb-title");
		var s = resultBanner.querySelector(".rb-sub");
		if (t) t.textContent = title;
		if (s) s.textContent = sub || "";
		resultBanner.hidden = false;
		if (reviewBtn) reviewBtn.hidden = false;
		if (silent) return;
		if (title === "你赢了") playSound("win");
		else if (title === "你输了") playSound("lose");
	}

	function hideResult() {
		if (resultBanner) resultBanner.hidden = true;
	}

	/* ---------------- 认输 / 求和 ---------------- */

	function resignGame() {
		if (over || busy || !history.length) return;
		over = true;
		setBusy(false);
		var winner = humanSide === RED ? "黑方" : "红方";
		statusEl.textContent = "你认输了，" + winner + "胜";
		turnEl.textContent = "对局结束";
		showResult("你认输了", winner + "获胜 · 共 " + history.length + " 手");
		persist();
	}

	function offerDraw() {
		if (over || busy) return;
		if (history.length < 16) {
			statusEl.textContent = "刚开局，电脑拒绝了和棋";
			playSound("move");
			return;
		}
		var bal = materialBalance();
		var aiAdv = humanSide === RED ? -bal : bal;
		if (aiAdv > 120) {
			statusEl.textContent = "电脑拒绝了和棋（它觉得自己占优）";
			playSound("move");
			return;
		}
		over = true;
		statusEl.textContent = "双方同意和棋";
		turnEl.textContent = "对局结束";
		showResult("和棋", "双方同意 · 共 " + history.length + " 手");
		persist();
	}

	/** 当前局面在整盘棋里出现过几次（含当前这次） */
	function repetitionCount() {
		// history 里已包含当前这手；先数历史中与当前局面相同的次数，再补上开局局面。
		var n = 0;
		for (var i = 0; i < history.length; i++) {
			if (history[i].hash === pos.hash) n++;
		}
		if (pos.hash === START_HASH) n++;
		return n;
	}

	/* ---------------- AI ---------------- */

	function ensureWorker() {
		if (worker) return worker;
		var engineUrl = new URL("/api/dsh-xiangqi/engine.js", location.href).href;
		var src =
			"importScripts(" + JSON.stringify(engineUrl) + ");\n" +
			"self.onmessage = function (e) {\n" +
			"  var XQ = self.XQ, d = e.data, p = new XQ.Position();\n" +
			"  p.bd.set(d.bd); p.side = d.side; p.recomputeHash();\n" +
			"  var r = XQ.think(p, { maxDepth: d.depth, timeMs: d.time, avoid: d.avoid || [] });\n" +
			"  self.postMessage({ kind: d.kind || 'ai', gen: d.gen, move: r.move, depth: r.depth, score: r.score, nodes: r.nodes });\n" +
			"};";
		var blob = new Blob([src], { type: "application/javascript" });
		worker = new Worker(URL.createObjectURL(blob));
		worker.onmessage = function (e) {
			workerReady = false;
			if (e.data.kind === "hint") onHint(e.data);
			else onAiMove(e.data);
		};
		worker.onerror = function () {
			workerReady = false;
			setBusy(false);
			thinkEl.textContent = "";
			statusEl.textContent = "AI 出错，改走随机着法";
			var ms = XQ.legalMoves(pos);
			if (ms.length) onAiMove({ move: ms[(Math.random() * ms.length) | 0], depth: 0, score: 0, gen: gen });
		};
		return worker;
	}

	/** 思考中锁住会改动棋局的按钮（新局仍可用，gen 会作废旧的回包） */
	function setBusy(v) {
		busy = v;
		undoBtn.disabled = v;
		hintBtn.disabled = v;
	}

	function aiTurn() {
		if (over || pos.side === humanSide) return;
		setBusy(true);
		thinkEl.textContent = "AI 思考中…";
		statusEl.textContent = "轮到 " + (pos.side === RED ? "红方" : "黑方") + "（电脑）";
		var lv = LEVELS[levelEl.value] || LEVELS.normal;
		var avoid = [];
		if (typeof XQREP !== "undefined") {
			var legalNow = XQ.legalMoves(pos);
			for (var ai = 0; ai < legalNow.length; ai++) {
				var probe = history.concat([{ mv: legalNow[ai], side: pos.side }]);
				var pj = XQREP.judge(probe, startPos);
				if (pj && pj.loser === pos.side) avoid.push(legalNow[ai]);
			}
		}
		ensureWorker().postMessage({
			kind: "ai",
			gen: gen,
			bd: Array.from(pos.bd),
			side: pos.side,
			depth: lv.depth,
			time: lv.time,
			avoid: avoid
		});
	}

	function onAiMove(res) {
		if (res.gen !== undefined && res.gen !== gen) return;
		setBusy(false);
		thinkEl.textContent = res.depth ? "深度 " + res.depth : "";
		if (over || !res.move) return;
		var legal = XQ.legalMoves(pos);
		if (legal.indexOf(res.move) < 0) res.move = legal[0];
		applyMove(res.move);
	}

	/** 向引擎要一条建议着法（不改动棋局） */
	function requestHint() {
		if (busy || over || pos.side !== humanSide) return;
		setBusy(true);
		thinkEl.textContent = "找棋中…";
		statusEl.textContent = "正在为你找一步…";
		var lv = LEVELS[levelEl.value] || LEVELS.normal;
		ensureWorker().postMessage({
			kind: "hint",
			gen: gen,
			bd: Array.from(pos.bd),
			side: pos.side,
			depth: Math.min(lv.depth, 5),
			time: Math.min(lv.time, 1200)
		});
	}

	function onHint(res) {
		if (res.gen !== undefined && res.gen !== gen) return;
		setBusy(false);
		thinkEl.textContent = "";
		if (over || !res.move || pos.side !== humanSide) { updateStatus(); return; }
		var legal = XQ.legalMoves(pos);
		if (legal.indexOf(res.move) < 0) { updateStatus(); return; }
		hintMv = res.move;
		selected = Math.floor(res.move / 100);
		targets = [res.move % 100];
		renderMarks();
		statusEl.textContent = "建议：" + XQ.moveToChinese(pos, res.move) + "（照着走，或自己另选）";
	}

	/* ---------------- 交互 ---------------- */

	function sqFromEvent(ev) {
		var r = boardEl.getBoundingClientRect();
		var dx = Math.round(((ev.clientX - r.left) / r.width) * 9 - 0.5);
		var dy = Math.round(((ev.clientY - r.top) / r.height) * 10 - 0.5);
		if (dx < 0 || dx > 8 || dy < 0 || dy > 9) return -1;
		var x = flip ? 8 - dx : dx;
		var y = flip ? dy : 9 - dy;
		return y * 9 + x;
	}

	function ownSide(p) {
		return (p & 8) !== 0 ? humanSide === BLACK : humanSide === RED;
	}

	boardEl.addEventListener("click", function (ev) {
		if (busy || over || pos.side !== humanSide) return;
		var sq = sqFromEvent(ev);
		if (sq < 0) return;
		var p = pos.bd[sq];

		if (selected >= 0 && targets.indexOf(sq) >= 0) {
			applyMove(selected * 100 + sq);
			if (!over && pos.side !== humanSide) aiTurn();
			return;
		}

		if (p && ownSide(p)) {
			selected = sq;
			hintMv = -1;
			var all = XQ.legalMoves(pos);
			targets = all.filter(function (m) { return Math.floor(m / 100) === sq; }).map(function (m) { return m % 100; });
			renderMarks();
			var nm = glyphOf(p);
			statusEl.textContent = "已选中 " + nm + "，点目标位置落子";
		} else {
			selected = -1;
			targets = [];
			hintMv = -1;
			renderMarks();
			statusEl.textContent = "点击棋子落子";
		}
	});

	function newGame() {
		startPos = new XQ.Position();
		pos = startPos.clone();
		START_HASH = startPos.hash;
		history = [];
		selected = -1;
		targets = [];
		hintMv = -1;
		over = false;
		reviewing = false;
		reviewPly = -1;
		lastResult = null;
		gen++; // 作废还在思考的旧请求
		setBusy(false);
		thinkEl.textContent = "";
		flip = humanSide === BLACK;
		if (reviewBar) reviewBar.hidden = true;
		if (reviewBtn) reviewBtn.hidden = true;
		hideResult();
		renderPieces();
		renderMarks();
		renderMoveList();
		renderCaptures();
		updateStatus();
		persist();
		if (pos.side !== humanSide) aiTurn();
	}

	/** 把整盘记谱复制到剪贴板 */
	function copyNotation() {
		if (!history.length) { statusEl.textContent = "还没有棋谱"; return; }
		var parts = [];
		for (var i = 0; i < history.length; i += 2) {
			var n = i / 2 + 1;
			var red = history[i] ? history[i].text : "";
			var black = history[i + 1] ? history[i + 1].text : "";
			parts.push(n + ". " + red + (black ? "  " + black : ""));
		}
		var txt = parts.join("\n");
		var settled = false;
		function done(ok) {
			if (settled) return;
			settled = true;
			if (ok) statusEl.textContent = "棋谱已复制（共 " + parts.length + " 回合）";
			else showNotation(txt);
		}
		function fallback() {
			var ta = document.createElement("textarea");
			ta.value = txt;
			document.body.appendChild(ta);
			ta.select();
			var ok = false;
			try { ok = document.execCommand("copy"); } catch (e) {}
			document.body.removeChild(ta);
			done(ok);
		}
		if (navigator.clipboard && navigator.clipboard.writeText) {
			navigator.clipboard.writeText(txt).then(function () { done(true); }, function () { fallback(); });
			setTimeout(function () { if (!settled) fallback(); }, 350);
		} else fallback();
	}

	/** 剪贴板不可用时，弹窗展示棋谱供手动复制 */
	function showNotation(txt) {
		var dlg = document.getElementById("notaDlg");
		if (!dlg) {
			dlg = document.createElement("div");
			dlg.id = "notaDlg";
			dlg.innerHTML = '<div class="box"><div class="hd"><span>棋谱</span>' +
				'<button type="button" class="x">×</button></div>' +
				'<textarea readonly spellcheck="false"></textarea>' +
				'<p class="tip">全选后按 Ctrl+C 复制</p></div>';
			document.body.appendChild(dlg);
			dlg.addEventListener("click", function (e) {
				if (e.target === dlg || e.target.className === "x") dlg.hidden = true;
			});
		}
		dlg.hidden = false;
		var ta = dlg.querySelector("textarea");
		ta.value = txt;
		setTimeout(function () { ta.focus(); ta.select(); }, 30);
	}

	undoBtn.addEventListener("click", undoMove);
	newBtn.addEventListener("click", newGame);
	hintBtn.addEventListener("click", requestHint);
	copyBtn.addEventListener("click", copyNotation);
	if (resignBtn) resignBtn.addEventListener("click", resignGame);
	if (drawBtn) drawBtn.addEventListener("click", offerDraw);
	if (reviewBtn) reviewBtn.addEventListener("click", enterReview);
	document.getElementById("rbReview").addEventListener("click", enterReview);
	document.getElementById("rbAgain").addEventListener("click", newGame);
	document.getElementById("rbClose").addEventListener("click", function () { hideResult(); });
	document.getElementById("rvFirst").addEventListener("click", function () { reviewGo(0); });
	document.getElementById("rvPrev").addEventListener("click", function () { reviewGo(reviewPly - 1); });
	document.getElementById("rvNext").addEventListener("click", function () { reviewGo(reviewPly + 1); });
	document.getElementById("rvLast").addEventListener("click", function () { reviewGo(history.length); });
	document.getElementById("rvExit").addEventListener("click", exitReview);
	movesEl.addEventListener("click", function (e) {
		var mv = e.target.closest ? e.target.closest(".mv[data-ply]") : null;
		if (!mv || !reviewing) return;
		reviewGo(+mv.dataset.ply);
	});
	document.addEventListener("keydown", function (e) {
		var t = e.target;
		var typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
		if (typing) {
			if (e.key === "Escape" && studyEl && !studyEl.hidden) t.blur();
			return;
		}
		if (studyEl && !studyEl.hidden) {
			if (e.key === "ArrowLeft") { e.preventDefault(); stopStudyAuto(); studyGoto(st.idx - 1); return; }
			if (e.key === "ArrowRight") { e.preventDefault(); stopStudyAuto(); studyGoto(st.idx + 1); return; }
			if (e.key === " ") { e.preventDefault(); toggleStudyAuto(); return; }
			if (e.key === "Escape") {
				var cd = document.getElementById("coachDlg");
				if (cd && !cd.hidden) { closeCoach(); return; }
				closeStudy();
				return;
			}
			return;
		}
		if (reviewing) {
			if (e.key === "ArrowLeft") { e.preventDefault(); reviewGo(reviewPly - 1); return; }
			if (e.key === "ArrowRight") { e.preventDefault(); reviewGo(reviewPly + 1); return; }
			if (e.key === "Home") { e.preventDefault(); reviewGo(0); return; }
			if (e.key === "End") { e.preventDefault(); reviewGo(history.length); return; }
			if (e.key === "Escape") { exitReview(); return; }
			return;
		}
		if (e.key === "Escape") {
			closeSkin();
			var d = document.getElementById("notaDlg");
			if (d) d.hidden = true;
		} else if ((e.ctrlKey || e.metaKey) && (e.key === "z" || e.key === "Z")) {
			e.preventDefault();
			undoMove();
		} else if ((e.ctrlKey || e.metaKey) && (e.key === "h" || e.key === "H")) {
			e.preventDefault();
			requestHint();
		}
	});

	window.addEventListener("resize", function () {
		layoutBoard();
		renderPieces();
		renderMarks();
		if (studyEl && !studyEl.hidden) { layoutStBoard(); stRenderBoard(); }
	});

	/* ---------------- 棋谱学习 ---------------- */

	var RECORDS = window.XQ_RECORDS || [];
	var LESSONS = window.XQ_LESSONS || {};
	var studyEl = document.getElementById("study");
	var stBoard = document.getElementById("stBoard");
	var stBoardWrap = stBoard ? stBoard.parentNode : null;
	var stListEl = document.getElementById("stList");
	var stCrumbEl = document.getElementById("stCrumb");
	var stSearchEl = document.getElementById("stSearch");
	var stMovesEl = document.getElementById("stMoves");
	var stMetaEl = document.getElementById("stMeta");
	var stPlyEl = document.getElementById("stPly");
	var stCountEl = document.getElementById("stCount");
	var stPlayBtn = document.getElementById("stPlay");
	var stCommentEl = document.getElementById("stComment");
	var stFiltersEl = document.getElementById("stFilters");
	var stResumeEl = document.getElementById("stResume");
	var stResumeTxtEl = document.getElementById("stResumeTxt");
	var stFavBtn = document.getElementById("stFav");

	var st = { rec: null, plies: [], idx: 0, flip: false, era: "all", q: "", timer: null, path: [], filter: "all" };
	var ST_TREE = null;
	var corpusReady = false, corpusLoading = false, corpusQueue = [];

	/* 收藏 / 最近学习（localStorage） */
	var STORE_KEY = "xq.study";
	var stStore = { fav: [], recent: [] };
	try {
		var storeRaw = JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
		if (storeRaw && Object.prototype.toString.call(storeRaw.fav) === "[object Array]") stStore.fav = storeRaw.fav;
		if (storeRaw && Object.prototype.toString.call(storeRaw.recent) === "[object Array]") stStore.recent = storeRaw.recent;
	} catch (e) { /* 首次或损坏时重置 */ }

	function saveStore() {
		try { localStorage.setItem(STORE_KEY, JSON.stringify(stStore)); } catch (e) {}
	}
	function recById(id) {
		for (var i = 0; i < RECORDS.length; i++) if (RECORDS[i].id === id) return RECORDS[i];
		return null;
	}
	function touchRecent(rec, ply) {
		if (!rec) return;
		var out = [];
		for (var i = 0; i < stStore.recent.length; i++) if (stStore.recent[i].id !== rec.id) out.push(stStore.recent[i]);
		out.unshift({ id: rec.id, ply: ply || 0, ts: Date.now() });
		stStore.recent = out.slice(0, 12);
		saveStore();
		updateResumeBar();
	}
	function updateRecentPly(ply) {
		if (!st.rec) return;
		for (var i = 0; i < stStore.recent.length; i++) {
			if (stStore.recent[i].id === st.rec.id) {
				stStore.recent[i].ply = ply;
				stStore.recent[i].ts = Date.now();
				saveStore();
				updateResumeBar();
				return;
			}
		}
		touchRecent(st.rec, ply);
	}
	function updateFavBtn() {
		if (!stFavBtn) return;
		var on = st.rec && stStore.fav.indexOf(st.rec.id) >= 0;
		stFavBtn.textContent = on ? "★ 已收藏" : "☆ 收藏";
		stFavBtn.classList.toggle("on", !!on);
	}
	function toggleFav() {
		if (!st.rec) return;
		var i = stStore.fav.indexOf(st.rec.id);
		if (i >= 0) stStore.fav.splice(i, 1);
		else stStore.fav.unshift(st.rec.id);
		saveStore();
		updateFavBtn();
		renderStudyList();
	}
	function updateResumeBar() {
		if (!stResumeEl) return;
		var r = stStore.recent.length ? recById(stStore.recent[0].id) : null;
		if (!r) { stResumeEl.hidden = true; return; }
		var ply = stStore.recent[0].ply || 0;
		if (stResumeTxtEl) stResumeTxtEl.textContent = recTitle(r) + (ply ? " · 第 " + ply + " 手" : "");
		stResumeEl.hidden = false;
	}

	/** 棋谱库体积大（93,625 局约 64MB），只在第一次打开「棋谱学习」时按需载入 */
	function loadCorpus(cb) {
		if (corpusReady) { cb(); return; }
		corpusQueue.push(cb);
		if (corpusLoading) return;
		corpusLoading = true;
		function fail() {
			corpusLoading = false;
			if (stListEl) stListEl.innerHTML = '<li class="empty">棋谱库载入失败，请点上方「重新载入」重试。</li>';
		}
		var s = document.createElement("script");
		s.src = "/api/dsh-xiangqi/records.js";
		s.onload = function () {
			var l = document.createElement("script");
			l.src = "/api/dsh-xiangqi/lessons.js";
			l.onload = function () {
				RECORDS = window.XQ_RECORDS || [];
				LESSONS = window.XQ_LESSONS || {};
				corpusReady = true;
				corpusLoading = false;
				ST_TREE = null;
				var q = corpusQueue; corpusQueue = [];
				for (var i = 0; i < q.length; i++) q[i]();
			};
			l.onerror = fail;
			document.head.appendChild(l);
		};
		s.onerror = fail;
		document.head.appendChild(s);
	}

	function recTitle(r) {
		if (r.era === "ancient") return (r.book || "古谱") + " · " + r.name + (r.no ? "（" + r.no + "）" : "");
		return r.red && r.black ? r.red + " 对 " + r.black : (r.name || "对局");
	}
	function recSub(r) {
		if (r.era === "ancient") return "古谱全局";
		return [r.event, r.result].filter(Boolean).join(" · ");
	}
	function recText(r) {
		return [r.name, r.book, r.red, r.black, r.event, r.year, r.result].filter(Boolean).join(" ");
	}

	/** 把 PGN 坐标着法转成引擎着法；古谱以黑方底线为第 0 行，现代以红方底线为第 0 行 */
	function decodeRecord(rec) {
		var ancient = rec.coord === "std" ? false : rec.era === "ancient";
		var toks = String(rec.moves || "").trim().split(/\s+/);
		var p = new XQ.Position(), out = [];
		for (var i = 0; i < toks.length; i++) {
			var t = toks[i].replace(/-/g, "");
			if (!/^[a-i][0-9][a-i][0-9]$/.test(t)) return null;
			var f1 = t.charCodeAt(0) - 97, r1 = +t[1], f2 = t.charCodeAt(2) - 97, r2 = +t[3];
			var y1 = ancient ? 9 - r1 : r1, y2 = ancient ? 9 - r2 : r2;
			var mv = (y1 * 9 + f1) * 100 + (y2 * 9 + f2);
			if (XQ.legalMoves(p).indexOf(mv) < 0) return null;
			var from = (mv / 100) | 0, to = mv % 100;
			var pc = p.bd[from], cap = p.bd[to];
			var text = XQ.moveToChinese(p, mv);
			p.makeMove(mv);
			var chk = XQ.inCheck(p, p.side);
			var mate = XQ.legalMoves(p).length === 0;
			out.push({ mv: mv, text: text, pc: pc, cap: cap, chk: chk, mate: mate });
		}
		return out.length ? out : null;
	}

	function esc(s) {
		return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
			return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
		});
	}
	function pieceName(code) {
		if (!code) return "";
		return XQ.constants.PIECE_CHAR[(code & 8) ? 1 : 0][code & 7];
	}
	function fmtEval(v) {
		if (v === undefined) return "";
		if (v === null) return "开局定式";
		if (v <= -30000) return "黑方胜势";
		if (v >= 9000) return "红方胜势";
		if (v <= -9000) return "黑方胜势";
		var f = v / 100;
		return (f > 0 ? "+" : "") + f.toFixed(1);
	}
	var TAG_CLASS = { "妙": "miao", "好": "hao", "误": "wu", "漏": "lou" };
	var TAG_LABEL = { "妙": "妙手", "好": "好棋", "误": "失误", "漏": "漏着" };

	var PLAYER_NOTES = {
		"柳大华": "柳大华（1950— ），湖北武汉人，1980、1981 年全国个人赛冠军，终结胡荣华十连霸，以盲棋与中后盘攻杀著称。",
		"胡荣华": "胡荣华（1945— ），上海人，1960 年 15 岁首夺全国冠军，1960–1979 年十连霸，共 14 次全国个人赛冠军。",
		"吕钦": "吕钦（1962— ），广东惠东人，多次全国个人赛冠军，以快棋与“快马飞刀”著称。",
		"许银川": "许银川（1975— ），广东惠来人，1993 年首夺全国冠军，六次全国个人赛冠军。",
		"李来群": "李来群（1959— ），河北邯郸人，1982 年首夺全国冠军，四次全国个人赛冠军。",
		"赵国荣": "赵国荣（1961— ），黑龙江哈尔滨人，四次全国个人赛冠军。",
		"杨官璘": "杨官璘（1925–2008），广东东莞人，1956、1957、1959、1962 年全国冠军，第一代“棋王”。",
		"徐天红": "徐天红（1960— ），江苏泰州人，1989 年全国个人赛冠军。",
		"陶汉明": "陶汉明（1966— ），辽宁人，1994 年全国个人赛冠军。"
	};

	var OPENING_SAY = {
		"炮二平五": "红方架起当头炮，炮镇中路、直指黑方中卒，是最常见也最有力的开局。",
		"炮八平五": "红方平炮中路，形成强攻中路的气势。",
		"炮2平5": "黑方还架中炮，双方在中路形成对峙，一场对攻战就此展开。",
		"砲2平5": "黑方以顺炮应战，中炮相对，形成对称对攻之势。",
		"马二进三": "红方跳正马，护住中兵、控制中路要点，与当头炮相呼应。",
		"马八进七": "红方跳起左马，双马齐出，阵形舒展。",
		"马8进7": "黑方跳马护中，先稳住中防。",
		"马2进3": "黑方跳右马，子力陆续出动。",
		"车一平二": "红方出直车，占据二路要道，准备从侧翼进攻。",
		"车九平八": "红方出左车，两车呼应，蓄势待发。",
		"车1平2": "黑方出车抢占通路，准备反击。",
		"车9平8": "黑方出车，右翼子力活跃起来。",
		"兵七进一": "红方挺七兵开通马路，是“仙人指路”式的试探。",
		"兵三进一": "红方挺三兵活通右马，稳中带攻。",
		"卒7进1": "黑方挺卒制马，限制红方马路。",
		"卒3进1": "黑方挺卒活马，均衡出动子力。",
		"士4进5": "补士固防，先稳住中防再图反击。",
		"士6进5": "补士固防，先稳住中防再图反击。",
		"相三进五": "飞相联中，巩固中路防守。",
		"象3进5": "飞象联中，巩固中路防守。"
	};

	function genVerb(t) {
		switch (t) {
			case 5: return "车走要道，抢占有利位置";
			case 4: return "马跃新位，寻找更好的出击点";
			case 6: return "炮移新线，调整火力方向";
			case 7: return "兵卒向前推进，扩大控制";
			case 2: return "士补中路，稳固防守";
			case 3: return "飞象巩固中防";
			case 1: return "老将移驾，暂避锋芒";
			default: return "子力调动，调整阵形";
		}
	}

	function materialScore(i) {
		var p = new XQ.Position();
		for (var k = 0; k <= i && k < st.plies.length; k++) p.makeMove(st.plies[k].mv);
		var cnt = materialOf(p), s = 0;
		for (var t = 1; t < 8; t++) {
			s += (cnt[0][t] || 0) * (XQ.constants.VAL[t] || 0);
			s -= (cnt[1][t] || 0) * (XQ.constants.VAL[t] || 0);
		}
		return s;
	}

	function moveComment(i) {
		var pl = st.plies[i];
		if (!pl) return "";
		var L = st.rec ? LESSONS[st.rec.id] : null;
		var side = (pl.pc & 8) ? 1 : 0;
		var sname = side ? "黑" : "红";
		var t = pl.pc & 7;
		var say = [];
		var up = OPENING_SAY[pl.text];
		if (i < 12 && up) say.push(up);
		else if (i < 12) say.push("开局阶段，" + genVerb(t) + "，稳步出动子力。");
		else say.push(genVerb(t) + "。");

		if (pl.cap) {
			var cv = XQ.constants.VAL[pl.cap & 7] || 0;
			var pv = XQ.constants.VAL[t] || 0;
			var gap = cv - pv;
			var cname = pieceName(pl.cap);
			if (gap >= 120) say.push("以" + pieceName(pl.pc) + "换" + cname + "，净赚子力，兑子划算。");
			else if (gap <= -120) say.push("用" + pieceName(pl.pc) + "换" + cname + "，子力上吃了亏，需要后续攻势来补偿。");
			else say.push("兑掉" + cname + "，双方子力相当，局面趋于简化。");
		}

		if (pl.mate) say.push("这一手形成绝杀，棋局就此结束。");
		else if (pl.chk) say.push("同时将军，对方必须应将，节奏被" + sname + "方掌握。");

		if (t === 7 && i > 16) {
			var to = pl.mv % 100, ty = (to / 9) | 0;
			var crossed = side === 0 ? ty <= 4 : ty >= 5;
			if (crossed) say.push("兵卒已经过河，逼近对方九宫，价值陡增。");
		}

		if (L && L.ev && L.ev[i] != null) {
			var prev = i > 0 && L.ev[i - 1] != null ? L.ev[i - 1] : L.ev[i];
			var d = L.ev[i] - prev;
			var gain = side === 0 ? d : -d;
			if (Math.abs(gain) >= 200) {
				say.push((gain > 0 ? sname + "方这一步收获明显" : sname + "方这一步略有亏损") +
					"（红方评分 " + fmtEval(L.ev[i]) + "）。");
			} else if (i >= 12 && i % 4 === 2) {
				say.push("局面大致平稳，红方评分 " + fmtEval(L.ev[i]) + "。");
			}
		}
		if (i > 0 && i % 6 === 0) {
			var ms = materialScore(i);
			if (Math.abs(ms) >= 150) say.push("此时" + (ms > 0 ? "红" : "黑") + "方多子约 " + Math.round(Math.abs(ms) / 100) + " 兵，子力占优。");
			else say.push("双方子力大体相当。");
		}
		return say.join("");
	}

	function studyComment(i) {
		var L = st.rec ? LESSONS[st.rec.id] : null;
		if (!L) return '<span class="dim">本局暂无讲解数据。</span>';
		if (i <= 0) {
			return "<b>棋局简介</b> " + esc(L.intro) +
				'<span class="hint-link">　点右上「讲解」查看全谱评注 ›</span>';
		}
		var pl = st.plies[i - 1];
		var side = (pl.pc & 8) ? "黑" : "红";
		var bits = [];
		if (pl.cap) bits.push("吃" + pieceName(pl.cap));
		if (pl.mate) bits.push("绝杀，棋局结束");
		else if (pl.chk) bits.push("将军");
		var tag = L.tg ? L.tg[i - 1] : "";
		var html = "<b>第 " + i + " 手 · " + side + "</b> " + esc(pl.text);
		if (bits.length) html += " · " + bits.join("、");
		if (tag) html += '<span class="tag ' + TAG_CLASS[tag] + '">' + TAG_LABEL[tag] + "</span>";
		if (L.ev) html += '<span class="ev">红方 ' + (L.ev[i - 1] == null ? "—" : fmtEval(L.ev[i - 1])) + "</span>";
		var cm = moveComment(i - 1);
		if (cm) html += '<div class="cm-say">' + esc(cm) + "</div>";
		return html;
	}

	function updateStudyComment() {
		if (stCommentEl) stCommentEl.innerHTML = studyComment(st.idx);
	}

	function materialOf(pos) {
		var cnt = [{}, {}];
		for (var sq = 0; sq < 90; sq++) {
			var c = pos.bd[sq];
			if (!c) continue;
			var side = (c & 8) ? 1 : 0, t = c & 7;
			cnt[side][t] = (cnt[side][t] || 0) + 1;
		}
		return cnt;
	}

	function matText(side, cnt) {
		var out = [], order = [5, 4, 6, 2, 3, 7];
		for (var i = 0; i < order.length; i++) {
			var t = order[i];
			if (cnt[t]) out.push(XQ.constants.PIECE_CHAR[side][t] + cnt[t]);
		}
		return out.join(" ") || "无子";
	}

	function materialOfStudy() {
		var p = new XQ.Position();
		for (var i = 0; i < st.idx && i < st.plies.length; i++) p.makeMove(st.plies[i].mv);
		return materialOf(p);
	}

	function lessonBrief(L) {
		if (!L || !L.tg || !L.ev) return "";
		var cnt = { "妙": 0, "好": 0, "误": 0, "漏": 0 }, total = 0;
		var best = -1, bestD = 0;
		for (var i = 0; i < L.tg.length; i++) {
			var tg = L.tg[i];
			if (!tg) continue;
			cnt[tg] = (cnt[tg] || 0) + 1;
			total++;
			var prev = i > 0 ? L.ev[i - 1] : 0;
			var d = Math.abs(L.ev[i] - prev);
			if (d > bestD) { bestD = d; best = i; }
		}
		if (!total) return "";
		var bits = [];
		for (var k in TAG_LABEL) if (cnt[k]) bits.push(TAG_LABEL[k] + " " + cnt[k]);
		var s = "全谱 " + st.plies.length + " 手，标记关键着法 " + total + " 处：" + bits.join("、") + "。";
		if (best >= 0) {
			var pl = st.plies[best];
			s += "第 " + (best + 1) + " 手（" + ((pl.pc & 8) ? "黑" : "红") + " " + esc(pl.text) +
				"）局面变化最大，红方评分 " + fmtEval(L.ev[best]) + "。";
		}
		return s;
	}

	function openCoach() {
		var dlg = document.getElementById("coachDlg");
		if (!dlg || !st.rec) return;
		var L = LESSONS[st.rec.id];
		document.getElementById("cdTitle").textContent = recTitle(st.rec) + " · 讲解";
		var intro = L ? esc(L.intro) : "本局暂无讲解数据。";
		if (L && L.op && intro.indexOf("开局「") < 0) intro += '<br><i>开局：' + esc(L.op) + "</i>";
		if (st.rec.era === "modern") {
			var pn = [];
			[st.rec.red, st.rec.black].forEach(function (nm) { if (PLAYER_NOTES[nm]) pn.push(PLAYER_NOTES[nm]); });
			if (pn.length) intro += '<div class="cd-bio">' + esc(pn.join(" ")) + "</div>";
		}
		var mb = materialOfStudy();
		intro += '<div class="cd-mat">当前子力　红 ' + matText(0, mb[0]) + ' ｜ 黑 ' + matText(1, mb[1]) + "</div>";
		if (L) { var brief = lessonBrief(L); if (brief) intro += '<div class="cd-brief">' + brief + "</div>"; }
		if (L && L.ev) intro += '<div class="cd-note">评分为引擎快速搜索所得，仅供体会棋势参考。</div>';
		document.getElementById("cdIntro").innerHTML = intro;
		renderCoachList(L);
		dlg.hidden = false;
	}

	var cdKeyOnly = false;

	function renderCoachList(L) {
		var el = document.getElementById("cdList");
		if (!el) return;
		var html = "", shown = 0;
		if (L) {
			for (var i = 0; i < st.plies.length; i++) {
				var tg = L.tg ? L.tg[i] : "";
				if (cdKeyOnly && !tg) continue;
				var pl = st.plies[i];
				var bits = [];
				if (pl.cap) bits.push("吃" + pieceName(pl.cap));
				if (pl.mate) bits.push("绝杀");
				else if (pl.chk) bits.push("将军");
				html += '<li data-ply="' + (i + 1) + '"><span class="no">第' + (i + 1) + "手</span>" +
					'<span class="tx"><b>' + ((pl.pc & 8) ? "黑" : "红") + " " + esc(pl.text) + "</b> " +
					(bits.length ? bits.join("、") + " " : "") +
					(tg ? '<span class="tag ' + TAG_CLASS[tg] + '">' + TAG_LABEL[tg] + "</span>" : "") +
					(L.ev ? '<span class="ev" style="color:var(--muted);font-size:11px"> 红方 ' + (L.ev[i] == null ? "—" : fmtEval(L.ev[i])) + "</span>" : "") +
					'<div class="cd-say">' + esc(moveComment(i)) + "</div></span></li>";
				shown++;
			}
		}
		if (!shown) html = '<li class="cd-empty" style="cursor:default">' + (cdKeyOnly ? "本局暂无标注的关键着法，可切换「全部着法」查看逐手讲解。" : "本局暂无讲解内容。") + "</li>";
		el.innerHTML = html;
	}

	function closeCoach() {
		var dlg = document.getElementById("coachDlg");
		if (dlg) dlg.hidden = true;
	}

	function layoutStBoard() {
		if (!stBoardWrap) return;
		var r = stBoardWrap.getBoundingClientRect();
		if (!r.width || !r.height) return;
		var w = Math.floor(Math.min(r.width, (r.height * 9) / 10));
		w = Math.max(170, w);
		stBoard.style.width = w + "px";
		stBoard.style.height = Math.round((w * 10) / 9) + "px";
	}

	function bookName(r) { return r.book || "其他古谱"; }
	function decadeOf(r) { return r.year ? Math.floor(r.year / 10) * 10 : 0; }
	function decadeName(d) { return d ? d + " 年代" : "年代不详"; }
	function eraName(r) { return r.era === "ancient" ? "古谱" : "现代名局"; }
	function catName(r) { return r.cat || "名局精选"; }

	function buildStudyTree() {
		var root = { children: {}, recs: [] };
		function ensure(node, key) {
			return node.children[key] || (node.children[key] = { children: {}, recs: [] });
		}
		RECORDS.forEach(function (r) {
			var a = ensure(root, r.era);
			if (r.era === "ancient") {
				ensure(a, bookName(r)).recs.push(r);
			} else if (r.cat === "历史赛事") {
				var ynode = ensure(ensure(a, catName(r)), (String(r.year || "").slice(0, 4) || "年份不详") + "年");
				ensure(ynode, r.book || "未分类").recs.push(r);
			} else {
				ensure(ensure(a, catName(r)), r.book || "未分类").recs.push(r);
			}
		});
		return root;
	}
	function treeCount(node) {
		var n = node.recs.length;
		Object.keys(node.children).forEach(function (k) { n += treeCount(node.children[k]); });
		return n;
	}

	function pathLabel(seg, i) {
		if (i === 0) return seg === "ancient" ? "古谱" : "现代名局";
		return seg;
	}

	function renderCrumb() {
		if (!stCrumbEl) return;
		if (st.q.trim()) {
			stCrumbEl.innerHTML = '<b data-crumb="0">全部棋谱</b><span class="sep">›</span><span>搜索“' + esc(st.q.trim()) + "”</span>";
			return;
		}
		if (st.filter !== "all") {
			stCrumbEl.innerHTML = '<b data-crumb="0">全部棋谱</b><span class="sep">›</span><span>' + (st.filter === "fav" ? "收藏" : "最近学习") + "</span>";
			return;
		}
		var parts = ['<b data-crumb="0">全部棋谱</b>'];
		for (var i = 0; i < st.path.length; i++) {
			parts.push('<span class="sep">›</span><b data-crumb="' + (i + 1) + '">' + esc(pathLabel(st.path[i], i)) + "</b>");
		}
		stCrumbEl.innerHTML = parts.join("");
	}

	function recLi(r, showPath) {
		return '<li data-id="' + r.id + '"' + (st.rec && st.rec.id === r.id ? ' class="on"' : "") + ">" +
			"<b>" + recTitle(r) + '</b><span class="sub">' + recSub(r) + "</span>" +
			(showPath ? '<span class="pathline">' + eraName(r) + " › " +
				(r.era === "ancient" ? bookName(r) : decadeName(decadeOf(r))) + "</span>" : "") + "</li>";
	}

	function folderLi(path, name, meta, cnt) {
		return '<li class="folder" data-path="' + path + '"><span class="ficon">▸</span>' +
			'<span class="fmain"><span class="fname">' + esc(name) + '</span><span class="fmeta">' + esc(meta) + "</span></span>" +
			'<span class="fcnt">' + cnt + "</span></li>";
	}

	function countEra(era) {
		var n = 0;
		for (var i = 0; i < RECORDS.length; i++) if (RECORDS[i].era === era) n++;
		return n;
	}

	function renderStudyList() {
		if (!stListEl || !corpusReady) return;
		if (!ST_TREE) ST_TREE = buildStudyTree();
		var q = st.q.trim().toLowerCase();
		var html = "", total = 0;
		if (stFiltersEl) {
			Array.prototype.forEach.call(stFiltersEl.querySelectorAll(".chip"), function (b) {
				b.classList.toggle("on", b.dataset.f === st.filter);
			});
		}
		if (q) {
			var rows = RECORDS.filter(function (r) { return recText(r).toLowerCase().indexOf(q) >= 0; });
			total = rows.length;
			rows.slice(0, 1000).forEach(function (r) { html += recLi(r, true); });
			if (rows.length > 1000) html += '<li class="empty">还有 ' + (rows.length - 1000) + " 局，请缩小搜索范围</li>";
			if (!rows.length) html = '<li class="empty">没有匹配的棋谱</li>';
		} else if (st.filter === "fav" || st.filter === "recent") {
			var ids = st.filter === "fav" ? stStore.fav : stStore.recent.map(function (x) { return x.id; });
			var seen = {}, list = [];
			for (var j = 0; j < ids.length; j++) {
				if (seen[ids[j]]) continue;
				seen[ids[j]] = 1;
				var rr = recById(ids[j]);
				if (rr) list.push(rr);
			}
			total = list.length;
			list.forEach(function (r) { html += recLi(r, true); });
			if (!list.length) html = '<li class="empty">' + (st.filter === "fav" ? "还没有收藏的棋谱，打开一局后点「☆ 收藏」。" : "还没有学习记录，打开任意棋谱会自动记录。") + "</li>";
		} else {
			var node = ST_TREE;
			for (var i = 0; i < st.path.length; i++) {
				node = node.children[st.path[i]];
				if (!node) break;
			}
			if (!node) {
				html = '<li class="empty">这个文件夹里还没有棋谱</li>';
			} else {
				total = treeCount(node);
				Object.keys(node.children).forEach(function (k) {
					var child = node.children[k], cnt = treeCount(child);
					var meta;
					if (st.path.length === 0) meta = k === "ancient" ? "历代古谱 · 全局谱" : "近现代赛事与名手对局";
					else if (st.path.length === 1 && st.path[0] === "modern") meta = k === "历史赛事" ? "1952–2014 全国赛事 · " + cnt + " 局" : "现代名局 · " + cnt + " 局";
					else meta = cnt + " 局";
					html += folderLi(st.path.concat([k]).join("|"), k === "ancient" ? "古谱" : k === "modern" ? "现代名局" : k, meta, cnt);
				});
				node.recs.slice(0, 400).forEach(function (r) { html += recLi(r, false); });
				if (node.recs.length > 400) html += '<li class="empty">本目录共 ' + node.recs.length + " 局，仅显示前 400 局；可用搜索或进入更细的文件夹。</li>";
			}
		}
		stCountEl.textContent = total + " 局";
		stListEl.innerHTML = html;
		renderCrumb();
	}

	function stRenderBoard() {
		if (!stBoard) return;
		var p = new XQ.Position();
		for (var i = 0; i < st.idx; i++) p.makeMove(st.plies[i].mv);
		var r = stBoard.getBoundingClientRect();
		var cw = (r.width * 0.9) / 9;
		Array.prototype.forEach.call(stBoard.querySelectorAll(".piece,.last,.lastRing"), function (n) { n.remove(); });
		for (var sq = 0; sq < 90; sq++) {
			var pc = p.bd[sq];
			if (!pc) continue;
			var x = sq % 9, y = (sq / 9) | 0;
			var el = document.createElement("div");
			el.className = "piece " + ((pc & 8) !== 0 ? "black" : "red");
			el.textContent = glyphOf(pc);
			el.style.left = (((st.flip ? 8 - x : x) + 0.5) / 9) * 100 + "%";
			el.style.top = (((st.flip ? y : 9 - y) + 0.5) / 10) * 100 + "%";
			el.style.width = cw * 0.86 + "px";
			el.style.height = cw * 0.86 + "px";
			el.style.fontSize = cw * 0.52 + "px";
			el.style.cursor = "default";
			stBoard.appendChild(el);
		}
		if (st.idx > 0) {
			var mv = st.plies[st.idx - 1].mv;
			[Math.floor(mv / 100), mv % 100].forEach(function (sq2) {
				var x2 = sq2 % 9, y2 = (sq2 / 9) | 0;
				var d = document.createElement("div");
				d.className = "lastRing";
				d.style.left = (((st.flip ? 8 - x2 : x2) + 0.5) / 9) * 100 + "%";
				d.style.top = (((st.flip ? y2 : 9 - y2) + 0.5) / 10) * 100 + "%";
				d.style.width = cw * 0.95 + "px";
				d.style.height = cw * 0.95 + "px";
				stBoard.appendChild(d);
			});
		}
	}

	function renderStudyMoves() {
		if (!stMovesEl) return;
		if (!st.plies.length) {
			stMovesEl.innerHTML = '<li class="empty">选择棋谱后这里显示着法</li>';
			return;
		}
		var html = "";
		var L = st.rec ? LESSONS[st.rec.id] : null;
		function tagAttr(k) {
			return L && L.tg && L.tg[k] ? ' data-tag="' + L.tg[k] + '"' : "";
		}
		for (var i = 0; i < st.plies.length; i += 2) {
			html += "<li><b>" + (i / 2 + 1) + ".</b>";
			html += '<span class="mv r' + (st.idx === i + 1 ? " on" : "") + '" data-ply="' + (i + 1) + '"' + tagAttr(i) + ">" + st.plies[i].text + "</span>";
			if (st.plies[i + 1]) html += '<span class="mv b' + (st.idx === i + 2 ? " on" : "") + '" data-ply="' + (i + 2) + '"' + tagAttr(i + 1) + ">" + st.plies[i + 1].text + "</span>";
			html += "</li>";
		}
		stMovesEl.innerHTML = html;
		var on = stMovesEl.querySelector(".mv.on");
		if (on && on.scrollIntoView) on.scrollIntoView({ block: "nearest" });
	}

	function updateStudyPly() {
		if (!stPlyEl) return;
		stPlyEl.textContent = st.idx + " / " + st.plies.length;
	}

	function studyGoto(i) {
		if (!st.plies.length) return;
		st.idx = Math.max(0, Math.min(st.plies.length, i));
		stRenderBoard();
		renderStudyMoves();
		updateStudyPly();
		updateStudyComment();
		updateRecentPly(st.idx);
	}

	function studyReset() {
		stopStudyAuto();
		st.rec = null;
		st.plies = [];
		st.idx = 0;
		if (stMetaEl) stMetaEl.textContent = "从左侧选择一局棋谱开始学习";
		if (stMovesEl) stMovesEl.innerHTML = "";
		if (stCommentEl) stCommentEl.innerHTML = '<span class="dim">从左侧目录或搜索框选择一局棋谱，点「自动」可按谱摆演。</span>';
		updateStudyPly();
		if (stBoard) stRenderBoard();
		updateFavBtn();
	}

	function loadStudy(rec) {
		var plies = decodeRecord(rec);
		if (!plies) { stMetaEl.textContent = "这局棋谱无法解析"; return; }
		stopStudyAuto();
		st.rec = rec;
		st.plies = plies;
		st.idx = 0;
		touchRecent(rec, 0);
		updateFavBtn();
		var L = LESSONS[rec.id];
		var nKey = 0;
		if (L && L.tg) for (var k = 0; k < L.tg.length; k++) if (L.tg[k]) nKey++;
		stMetaEl.innerHTML = "<b>" + recTitle(rec) + "</b><span>" + recSub(rec) + "</span><span>共 " + plies.length + " 手</span>" +
			(nKey ? "<span>关键着法 " + nKey + " 处</span>" : "");
		renderStudyList();
		stRenderBoard();
		renderStudyMoves();
		updateStudyPly();
		updateStudyComment();
	}

	function stopStudyAuto() {
		if (st.timer) { clearInterval(st.timer); st.timer = null; }
		if (stPlayBtn) { stPlayBtn.textContent = "自动"; stPlayBtn.classList.remove("on"); }
	}

	function toggleStudyAuto() {
		if (st.timer) { stopStudyAuto(); return; }
		if (!st.plies.length) return;
		if (st.idx >= st.plies.length) st.idx = 0;
		stPlayBtn.textContent = "暂停";
		stPlayBtn.classList.add("on");
		st.timer = setInterval(function () {
			if (st.idx >= st.plies.length) { stopStudyAuto(); return; }
			studyGoto(st.idx + 1);
		}, 720);
	}

	function openStudy() {
		if (!studyEl) return;
		studyEl.hidden = false;
		updateResumeBar();
		layoutStBoard();
		if (!corpusReady) {
			if (stListEl) stListEl.innerHTML = '<li class="empty">正在载入棋谱库（93,625 局，首次约 1–2 秒）…</li>';
			if (stCountEl) stCountEl.textContent = "载入中…";
			loadCorpus(function () { if (!studyEl.hidden) openStudy(); });
			return;
		}
		if (!st.rec && RECORDS.length) loadStudy(RECORDS[0]);
		else { renderStudyList(); stRenderBoard(); renderStudyMoves(); updateStudyPly(); updateStudyComment(); }
	}

	function closeStudy() {
		stopStudyAuto();
		studyEl.hidden = true;
	}

	function initStudy() {
		if (!studyEl || !stBoard) return;
		drawBoardBackgroundInto(stBoard);
		// 容器尺寸变化（不只窗口 resize）时重排棋谱棋盘，避免窄屏下棋盘被裁切
		if (window.ResizeObserver && stBoardWrap) {
			var ro = new ResizeObserver(function () {
				if (studyEl.hidden) return;
				layoutStBoard();
				stRenderBoard();
			});
			ro.observe(stBoardWrap);
		}
		document.getElementById("tabStudy").addEventListener("click", openStudy);
		document.getElementById("stClose").addEventListener("click", closeStudy);
		document.getElementById("stFirst").addEventListener("click", function () { stopStudyAuto(); studyGoto(0); });
		document.getElementById("stPrev").addEventListener("click", function () { stopStudyAuto(); studyGoto(st.idx - 1); });
		document.getElementById("stNext").addEventListener("click", function () { stopStudyAuto(); studyGoto(st.idx + 1); });
		document.getElementById("stLast").addEventListener("click", function () { stopStudyAuto(); studyGoto(st.plies.length); });
		document.getElementById("stFlip").addEventListener("click", function () { st.flip = !st.flip; stRenderBoard(); });
		if (stFavBtn) stFavBtn.addEventListener("click", toggleFav);
		if (stFiltersEl) stFiltersEl.addEventListener("click", function (ev) {
			var b = ev.target.closest ? ev.target.closest(".chip[data-f]") : null;
			if (!b) return;
			st.filter = b.dataset.f;
			st.q = "";
			if (stSearchEl) stSearchEl.value = "";
			renderStudyList();
		});
		if (stResumeEl) stResumeEl.addEventListener("click", function () {
			if (!stStore.recent.length) return;
			var e0 = stStore.recent[0];
			var r = recById(e0.id);
			if (!r) return;
			loadStudy(r);
			if (e0.ply) studyGoto(e0.ply);
		});
		document.getElementById("stCoach").addEventListener("click", openCoach);
		var coachDlg = document.getElementById("coachDlg");
		if (coachDlg) {
			document.getElementById("cdClose").addEventListener("click", closeCoach);
			var cdAll = document.getElementById("cdAll"), cdKey = document.getElementById("cdKey");
			function setCdKeyOnly(v) {
				cdKeyOnly = v;
				if (cdAll) cdAll.classList.toggle("on", !v);
				if (cdKey) cdKey.classList.toggle("on", v);
				if (st.rec) renderCoachList(LESSONS[st.rec.id]);
			}
			if (cdAll) cdAll.addEventListener("click", function () { setCdKeyOnly(false); });
			if (cdKey) cdKey.addEventListener("click", function () { setCdKeyOnly(true); });
			coachDlg.addEventListener("click", function (e) {
				if (e.target === coachDlg) { closeCoach(); return; }
				var row = e.target.closest ? e.target.closest("li[data-ply]") : null;
				if (!row) return;
				closeCoach();
				stopStudyAuto();
				studyGoto(+row.dataset.ply);
			});
		}
		stPlayBtn.addEventListener("click", toggleStudyAuto);
		stListEl.addEventListener("click", function (e) {
			var f = e.target.closest ? e.target.closest("li[data-path]") : null;
			if (f) {
				st.path = f.dataset.path.split("|");
				st.q = "";
				st.filter = "all";
				if (stSearchEl) stSearchEl.value = "";
				studyReset();
				renderStudyList();
				return;
			}
			var li = e.target.closest ? e.target.closest("li[data-id]") : null;
			if (!li) return;
			for (var i = 0; i < RECORDS.length; i++) if (RECORDS[i].id === li.dataset.id) { loadStudy(RECORDS[i]); break; }
		});
		if (stCrumbEl) stCrumbEl.addEventListener("click", function (e) {
			var b = e.target.closest ? e.target.closest("b[data-crumb]") : null;
			if (!b) return;
			var n = +b.dataset.crumb;
			st.path = st.path.slice(0, n);
			st.filter = "all";
			studyReset();
			renderStudyList();
		});
		stMovesEl.addEventListener("click", function (e) {
			var mv = e.target.closest ? e.target.closest(".mv[data-ply]") : null;
			if (!mv) return;
			stopStudyAuto();
			studyGoto(+mv.dataset.ply);
		});
		stSearchEl.addEventListener("input", function () { st.q = stSearchEl.value; renderStudyList(); });
		updateFavBtn();
		updateResumeBar();
	}

	/* ---------------- 辅助设置 ---------------- */

	function initOptions() {
		var o = {};
		try { o = JSON.parse(localStorage.getItem("xq.opts") || "{}") || {}; } catch (e) { /* 忽略 */ }
		if (typeof o.coord === "boolean") showCoords = o.coord;
		if (typeof o.sound === "boolean") soundOn = o.sound;
		if (o.anim != null && !isNaN(+o.anim)) animMs = +o.anim;
		if (optCoordEl) optCoordEl.checked = showCoords;
		if (optSoundEl) optSoundEl.checked = soundOn;
		if (optAnimEl) optAnimEl.value = String(animMs);
		function save() {
			try { localStorage.setItem("xq.opts", JSON.stringify({ coord: showCoords, sound: soundOn, anim: animMs })); } catch (e) {}
		}
		if (optCoordEl) optCoordEl.addEventListener("change", function () { showCoords = optCoordEl.checked; save(); renderCoords(); });
		if (optSoundEl) optSoundEl.addEventListener("change", function () {
			soundOn = optSoundEl.checked;
			save();
			if (soundOn) playSound("move");
		});
		if (optAnimEl) optAnimEl.addEventListener("change", function () { animMs = +optAnimEl.value || 0; save(); });
	}

	/* ---------------- 启动 ---------------- */

	// 记住上次的执子与难度（浮层每次打开都会重新载入页面）
	try {
		if (localStorage.getItem("xq.side") === "black") humanSide = BLACK;
		var savedLevel = localStorage.getItem("xq.level");
		if (savedLevel && LEVELS[savedLevel]) levelEl.value = savedLevel;
	} catch (e) { /* 无痕模式下忽略 */ }
	restoreGame();
	flip = humanSide === BLACK;
	if (sideEl) {
		sideEl.value = humanSide === BLACK ? "black" : "red";
		sideEl.addEventListener("change", function () {
			humanSide = sideEl.value === "black" ? BLACK : RED;
			try { localStorage.setItem("xq.side", sideEl.value); } catch (e) {}
			newGame();
			statusEl.textContent = humanSide === RED ? "已换边：你执红，红先" : "已换边：你执黑，电脑先走";
		});
	}
	levelEl.addEventListener("change", function () {
		try { localStorage.setItem("xq.level", levelEl.value); } catch (e) {}
	});

	layoutBoard();
	// 面板以 iframe 方式打开时，首次 layoutBoard 可能拿到 0 尺寸，棋子会按 0 宽渲染。
	// 监听容器尺寸变化，等面板真正显示出来后重排一次。
	if (window.ResizeObserver && typeof wrapEl !== "undefined" && wrapEl) {
		var mainRaf = 0;
		var mainRO = new ResizeObserver(function () {
			if (mainRaf) return;
			mainRaf = requestAnimationFrame(function () {
				mainRaf = 0;
				layoutBoard();
				renderPieces();
				renderMarks();
			});
		});
		mainRO.observe(wrapEl);
	}
	initOptions();
	initSkinPanel();
	applySkin();
	drawBoardBackground();
	initStudy();
	renderPieces();
	renderMarks();
	renderMoveList();
	renderCaptures();
	updateStatus();
	if (restored) statusEl.textContent = "已恢复上一局 · " + statusEl.textContent;
	if (pos.side !== humanSide) aiTurn();

	// 测试钩子：仅 ?xqtest=1 时暴露，供 CDP 自动化测试双方走子与棋例结果。
	if (/[?&]xqtest=1/.test(location.search)) {
		window.__xqTest = {
			load: function (fen) {
				var parts = fen.trim().split(/\s+/);
				var rows = parts[0].split("/");
				var p = new XQ.Position();
				p.bd = new Int8Array(90);
				var map = { k: 1, a: 2, b: 3, n: 4, r: 5, c: 6, p: 7 };
				for (var r = 0; r < 10; r++) {
					var y = 9 - r, x = 0;
					for (var ci = 0; ci < rows[r].length; ci++) {
						var ch = rows[r][ci];
						if (/\d/.test(ch)) { x += Number(ch); continue; }
						var t = map[ch.toLowerCase()];
						p.bd[y * 9 + x] = t | (ch === ch.toUpperCase() ? 0 : 8);
						x++;
					}
				}
				p.side = parts[1] === "b" ? XQ.constants.BLACK : XQ.constants.RED;
				p.recomputeHash();
				startPos = p.clone();
				pos = p;
				START_HASH = startPos.hash;
				history = [];
				selected = -1; targets = []; hintMv = -1;
				over = false; reviewing = false; reviewPly = -1;
				flip = humanSide === XQ.constants.BLACK;
				renderPieces(); renderMarks(); renderMoveList(); renderCaptures(); updateStatus();
			},
			apply: function (ucci) {
				var from = Number(ucci[1]) * 9 + (ucci.charCodeAt(0) - 97);
				var to = Number(ucci[3]) * 9 + (ucci.charCodeAt(2) - 97);
				var mv = from * 100 + to;
				if (XQ.legalMoves(pos).indexOf(mv) < 0) throw new Error("illegal " + ucci + " at " + history.length);
				applyMove(mv);
				return { status: statusEl.textContent, over: over, moves: history.length };
			},
			state: function () {
				var b = document.querySelector("#resultBanner");
				return {
					status: statusEl.textContent,
					over: over,
					moves: history.length,
					banner: b && !b.hidden ? b.textContent : "",
					rep: typeof XQREP !== "undefined",
					judge: typeof XQREP !== "undefined" ? XQREP.judge(history, startPos) : null,
					lastHashes: history.slice(-4).map(function (h) { return h.hash; }),
					posHash: pos.hash
				};
			},
			reset: function () { newGame(); }
		};
	}
})();
