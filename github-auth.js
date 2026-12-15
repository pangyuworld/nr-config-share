"use strict";

window.NRGitHubAuth = (() => {
  function parseBase(base) {
    if (!base) return "";
    try {
      const url = new URL(base);
      if (url.protocol === "https:" && !url.username && !url.password && !url.search && !url.hash) {
        return url.origin + url.pathname.replace(/\/+$/, "");
      }
    } catch {
      // Authorization is optional when the service URL is not configured.
    }
    return "";
  }

  function activeSession(entry, base) {
    return entry?.base === base && typeof entry.session === "string" && entry.session.length > 0
      && typeof entry.login === "string" && entry.login.length > 0
      && Number.isFinite(entry.expires_at) && entry.expires_at * 1000 > Date.now();
  }

  function base64Url(bytes) {
    return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  async function begin(base) {
    const verifier = base64Url(crypto.getRandomValues(new Uint8Array(32)));
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
    const data = await request(base, "/auth/start", { challenge: base64Url(new Uint8Array(digest)) });
    let authorizeUrl;
    try {
      authorizeUrl = new URL(data?.authorize_url);
    } catch {
      throw new Error(message("oauth_start_response"));
    }
    const state = data?.state;
    const urlStates = authorizeUrl.searchParams.getAll("state");
    if (authorizeUrl.origin !== "https://github.com" || authorizeUrl.pathname !== "/login/oauth/authorize"
        || authorizeUrl.username || authorizeUrl.password || authorizeUrl.hash
        || typeof state !== "string" || !state.trim() || urlStates.length !== 1 || urlStates[0] !== state) {
      throw new Error(message("oauth_start_response"));
    }
    return { state, verifier, url: authorizeUrl.href };
  }

  async function request(base, path, body, session, onExpired) {
    const headers = { "Content-Type": "application/json" };
    if (session) headers.Authorization = `Bearer ${session}`;
    const comment = path.startsWith("/issues/");
    const login = path.startsWith("/auth/");

    let response;
    try {
      response = await fetch(`${base}${path}`, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        credentials: "omit",
        redirect: "error",
        cache: "no-store",
      });
    } catch {
      if (comment) throw new Error("暂时无法确认追评是否发布。请先查看原帖的讨论串，再重试。");
      throw new Error(path === "/issues" ? "暂时无法确认提交结果。请先到 GitHub 查看是否已创建，再重试。" : "无法连接 GitHub 登录服务。请稍后重试。");
    }

    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const expiredSession = response.status === 401 && session;
      if (expiredSession) onExpired?.();
      const error = expiredSession ? "auth_required" : data?.error;
      const reference = data?.reference;
      const detail = typeof reference === "string" && /^[A-Za-z0-9-]{8,36}$/.test(reference) ? `（故障编号 ${reference}）` : "";
      if (login && (!error || error === "not_found" || error === "login_failed" || error === "upstream_error")) {
        throw new Error(`GitHub ${path === "/auth/start" ? "登录启动" : "授权回调"}失败（HTTP ${response.status}）。请重新发起登录。${detail}`);
      }
      throw new Error(message(error, comment) + detail);
    }
    return data;
  }

  function message(code, comment = false) {
    switch (code) {
      case "not_configured": return "站内提交暂不可用，GitHub 登录服务尚未配置。";
      case "auth_required": return "GitHub 登录已过期。请重新登录后提交。";
      case "access_denied": return "GitHub 授权未完成。请重新登录后提交。";
      case "oauth_request_invalid": return "GitHub 登录请求无效。请刷新页面后重新登录。";
      case "oauth_state_invalid": return "GitHub 登录请求已失效。请在同一个标签页重新发起登录。";
      case "oauth_code_invalid": return "GitHub 授权码已失效。请重新发起登录获取新的授权码。";
      case "oauth_configuration": return "GitHub 拒绝了网站的授权配置。请把故障编号发给管理员。";
      case "oauth_email_unverified": return "请先在 GitHub 验证主邮箱，然后重新登录。";
      case "oauth_exchange_timeout": return "登录服务等待 GitHub 换取登录令牌超时。请重新发起登录。";
      case "oauth_exchange_unavailable": return "登录服务未能从 GitHub 换取登录令牌。请稍后重新登录。";
      case "oauth_profile_timeout": return "读取 GitHub 账号资料超时。请重新发起登录。";
      case "oauth_profile_unavailable": return "登录服务暂时无法读取 GitHub 账号资料。请稍后重新登录。";
      case "oauth_start_response": return "登录服务返回了无效的 GitHub 授权地址。请重新发起登录。";
      case "oauth_session_invalid": return "授权返回后，本站未能建立登录会话。请重新发起登录。";
      case "invalid_issue": return "GitHub 未接受这条 Issue。请检查标题和正文。";
      case "invalid_comment": return "GitHub 未接受这条追评。请检查内容后重试。";
      case "issue_unavailable": return "原帖已关闭或暂不可访问。";
      case "repository_unavailable": return comment ? "GitHub 拒绝了这条追评。请查看原帖是否允许回复。" : "当前仓库无法通过此站点提交 Issue。";
      case "rate_limited": return "GitHub 请求过于频繁。请稍后再试。";
      case "upstream_error": return comment ? "GitHub 暂时无法处理追评。请先检查是否已发布，再重试。" : "GitHub 暂时无法处理请求。请检查是否已创建，再重试。";
      default: return comment ? "追评提交失败。请稍后重试。" : "Issue 提交失败。请稍后重试。";
    }
  }

  return Object.freeze({ parseBase, activeSession, begin, request, message });
})();
