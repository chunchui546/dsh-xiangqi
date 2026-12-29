/**
 * 本插件 HTTP 路由的信任栅栏。
 *
 * 游戏页是同源页面，本身不花钱，但它跑在 Web GUI 的 origin 上，而 GUI 可能被
 * LAN 绑定、反向代理或隧道暴露出去；因此只接受 Host 是回环地址或显式受信
 * authority、且不是跨站发起的请求。浏览器无法从别的 origin 伪造这些头。
 *
 * @module dsh-xiangqi/trust
 */

/** 大小写无关地读一个头（Node 会小写，测试桩不一定）。 */
function headerOf(headers, name) {
	const value = headers?.[name];
	if (typeof value === "string") return value;
	if (Array.isArray(value) && typeof value[0] === "string") return value[0];
	return undefined;
}

/**
 * 从 `Host` 头里取出主机名（IPv6 方括号保留）。
 *
 * @param host - 原始头值。
 * @returns 主机名，无法解析时返回 null。
 */
export function authorityHostname(host) {
	try {
		return new URL(`http://${host}`).hostname.toLowerCase();
	} catch {
		return null;
	}
}

/**
 * 主机名是不是回环写法。
 *
 * @param hostname - 已小写的主机名。
 * @returns localhost / 127.0.0.0-8 / ::1 时为 true。
 */
export function isLoopbackHostname(hostname) {
	if (hostname === "localhost" || hostname === "::1" || hostname === "[::1]") return true;
	return /^127(?:\.\d{1,3}){3}$/.test(hostname);
}

/**
 * `Host` 是否命中运行时受信 authority 列表。
 *
 * @param host - 原始 `Host` 头值。
 * @param trustedHosts - webRuntime.trustedHosts（`host` 或 `host:port`）。
 * @returns 完全相等时为 true。
 */
export function isTrustedAuthority(host, trustedHosts) {
	if (!Array.isArray(trustedHosts)) return false;
	const wanted = host.toLowerCase();
	return trustedHosts.some((entry) => typeof entry === "string" && entry.toLowerCase() === wanted);
}

/**
 * 栅栏本身。
 *
 * @param request - HTTP 请求。
 * @param trustedHosts - webRuntime.trustedHosts。
 * @returns 允许访问时为 true。
 */
export function isTrustedRequest(request, trustedHosts) {
	const host = headerOf(request?.headers, "host");
	if (host === undefined) return false;
	const hostname = authorityHostname(host);
	if (hostname === null) return false;
	if (!isLoopbackHostname(hostname) && !isTrustedAuthority(host, trustedHosts)) return false;
	if (headerOf(request?.headers, "sec-fetch-site") === "cross-site") return false;
	const origin = headerOf(request?.headers, "origin");
	if (origin === undefined) return true;
	try {
		return new URL(origin).hostname.toLowerCase() === hostname;
	} catch {
		return false;
	}
}
