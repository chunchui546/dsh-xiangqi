/* dsh-xiangqi — 浏览器半边：在 shell.overlay 上挂一个 🀄 按钮，点开是一张嵌了游戏页的浮层卡片。 */
window.__ModuleLoader__.load({
	id: "@ggboy123/dsh-xiangqi",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;

		var React = require("react");
		var h = React.createElement;

		var PLAY_ROUTE = "/api/dsh-xiangqi/play";
		var TAG_ID = "dsh-xiangqi/panel.css";
		var CSS = [
			".dsxq_btn{box-sizing:border-box;position:fixed;left:16px;bottom:126px;z-index:2147483000;height:44px;min-width:44px;padding:0 14px;display:inline-flex;align-items:center;justify-content:center;gap:8px;border:none;border-radius:22px;background:#2a1f1a;color:#f0d9b5;box-shadow:0 6px 24px rgba(0,0,0,.35);cursor:pointer;user-select:none;font-size:19px;line-height:20px}",
			".dsxq_btn:hover{background:#3a2b23}",
			".dsxq_panel{box-sizing:border-box;position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:2147483000;width:min(96vw,1120px);height:min(92vh,760px);display:flex;flex-direction:column;gap:8px;padding:10px;border-radius:16px;background:#1f2430;color:#e6e8ee;box-shadow:0 24px 70px rgba(0,0,0,.6);font-size:13px}",
			".dsxq_bar{flex:none;display:flex;align-items:center;gap:8px}",
			".dsxq_title{font-size:14px;font-weight:600;line-height:20px}",
			".dsxq_tag{font-size:11px;color:#6b7280}",
			".dsxq_ghost{margin-left:auto;box-sizing:border-box;height:26px;padding:0 10px;border:1px solid #3a4150;border-radius:6px;background:transparent;color:#9aa2b1;cursor:pointer;font-size:12px}",
			".dsxq_ghost+.dsxq_ghost{margin-left:0}",
			".dsxq_ghost:hover{background:#2a3140;color:#e6e8ee}",
			".dsxq_frame{flex:1;min-height:0;width:100%;border:1px solid #3a4150;border-radius:12px;background:#14171d;display:block}"
		].join("");

		function ensureStyles() {
			if (typeof document === "undefined") return;
			if (document.querySelector('style[data-plugin-css="' + TAG_ID + '"]') !== null) return;
			var style = document.createElement("style");
			style.setAttribute("data-plugin-css", TAG_ID);
			style.textContent = CSS;
			document.head.appendChild(style);
		}

		function XiangqiPanel() {
			var openState = React.useState(false);
			var open = openState[0];
			var setOpen = openState[1];
			var nonceState = React.useState(0);
			var nonce = nonceState[0];
			var setNonce = nonceState[1];
			var everState = React.useState(false);
			var everOpened = everState[0];
			var setEverOpened = everState[1];

			React.useEffect(function () {
				ensureStyles();
			}, []);

			function openPanel() {
				setEverOpened(true);
				setOpen(true);
			}

			return h("div", { className: "dsxq_root" }, [
				h(
					"button",
					{
						key: "launcher",
						className: "dsxq_btn",
						title: "中国象棋",
						style: open ? { display: "none" } : null,
						onClick: openPanel
					},
					"🀄"
				),
				everOpened
					? h(
							"div",
							{ key: "panel", className: "dsxq_panel", style: open ? null : { display: "none" } },
							[
								h("div", { className: "dsxq_bar", key: "bar" }, [
									h("span", { className: "dsxq_title", key: "t" }, "中国象棋"),
									h("span", { className: "dsxq_tag", key: "tag" }, "本地引擎 · 不消耗额度"),
									h(
										"button",
										{ className: "dsxq_ghost", key: "reload", onClick: function () { setNonce(nonce + 1); } },
										"重新载入"
									),
									h(
										"button",
										{ className: "dsxq_ghost", key: "close", onClick: function () { setOpen(false); } },
										"收起 ✕"
									)
								]),
								h("iframe", {
									className: "dsxq_frame",
									key: nonce,
									src: PLAY_ROUTE + "?v=" + nonce,
									title: "中国象棋"
								})
							]
						)
					: null
			]);
		}

		function apply(ctx) {
			ctx.slots.inject("shell.overlay", function () {
				return ctx.slots.register(
					{
						name: "shell.overlay",
						id: "dsh-xiangqi:overlay",
						order: 111,
						inject: function () { return {}; }
					},
					XiangqiPanel
				);
			});
		}

		module.exports = { apply: apply, inject: ["slots"] };
		return module.exports;
	}
});
