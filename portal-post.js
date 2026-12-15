"use strict";

window.NRPublicPost = (() => {
  const auth = window.NRGitHubAuth;
  const config = window.ISSUES_CONFIG ?? {};
  const base = auth.parseBase(config.authApi) || auth.parseBase(config.authPreviewApi);
  const repository = `${config.owner}/${config.repo}`;
  const authKey = `issue-auth:${repository}`;
  const pendingKey = `${authKey}:portal-pending`;
  const sessionKey = `${authKey}:session`;
  const setupKey = `issue-setup:${repository}:v1`;
  let currentSession;

  function read(storage, key) {
    try {
      return JSON.parse(window[storage].getItem(key));
    } catch {
      return null;
    }
  }

  function forget(key) {
    try {
      sessionStorage.removeItem(key);
    } catch {
      // This browser may have disabled session storage.
    }
  }

  function session() {
    const saved = currentSession ?? read("sessionStorage", sessionKey);
    return base && auth.activeSession(saved, base) ? saved : null;
  }

  function claimReturn(url) {
    const state = url.searchParams.get("state");
    const pending = read("sessionStorage", pendingKey);
    if (!state || pending?.state !== state || typeof pending.verifier !== "string" ||
        !/^#\/write(?:\?.*)?$/.test(pending.hash)) return null;
    forget(pendingKey);
    return { pending, state, code: url.searchParams.get("code"), error: url.searchParams.get("error") };
  }

  async function start(hash, draft, signal) {
    if (!base) throw new Error(auth.message("not_configured"));
    const { url, state, verifier } = await auth.begin(base);
    if (signal?.aborted) return;
    try {
      sessionStorage.setItem(pendingKey, JSON.stringify({ base, hash, state, verifier, draft }));
    } catch {
      throw new Error("无法保存登录状态和草稿。请允许此站点使用会话存储后重试。");
    }
    location.assign(url);
  }

  async function finish({ pending, state, code, error }) {
    if (!base || pending.base !== base) throw new Error("登录服务地址已更新。请重新发起 GitHub 登录。");
    if (error || !code) throw new Error(error === "access_denied" ? auth.message(error) : "GitHub 未返回有效的授权码。请重新发起登录。");
    const data = await auth.request(base, "/auth/session", { code, state, verifier: pending.verifier });
    const entry = { base, session: data?.session, login: data?.login, expires_at: data?.expires_at };
    if (!auth.activeSession(entry, base)) throw new Error(auth.message("oauth_session_invalid"));
    try {
      sessionStorage.setItem(sessionKey, JSON.stringify(entry));
      currentSession = undefined;
    } catch {
      // The editor can still publish in the current page.
      currentSession = entry;
    }
  }

  function defaults() {
    const saved = read("localStorage", setupKey);
    const versions = { ...saved?.versions };
    for (const { id, name } of window.NRData.games) {
      if (Object.hasOwn(versions, name)) versions[id] = versions[name];
    }
    return { common: saved?.common, versions };
  }

  function rememberSetup(values, game) {
    if (values.omitSetup) return;
    const { gameVersion, ...common } = values.setup ?? {};
    const versions = { ...read("localStorage", setupKey)?.versions };
    if (game && gameVersion) versions[game] = gameVersion;
    else if (game) delete versions[game];
    try {
      localStorage.setItem(setupKey, JSON.stringify({ common, versions }));
    } catch {
      // The publication is already complete.
    }
  }

  async function publish(values) {
    const saved = session();
    if (!saved) throw new Error(auth.message("auth_required"));
    const tags = window.PostTags;
    const game = window.NRData.games.find(item => item.id === values.game)?.name ?? values.game;
    const content = tags.splitStyleCode(values);
    const body = tags.formatDiscussionBody(content.body, [values.category], values.tags.join("、"), game,
      values.omitSetup ? null : values.setup, content.code);
    if (tags.isFeedback({ body })) throw new Error("平台反馈请通过留言板提交。");
    if (body.length > 65536) throw new Error("正文、风格码和标签合计过长，请缩短后再提交。");
    const issue = await auth.request(base, "/issues", { title: values.title, body }, saved.session, () => {
      currentSession = undefined;
      forget(sessionKey);
    });
    if (!Number.isSafeInteger(issue?.number) || issue.number < 1) throw new Error(auth.message("upstream_error"));
    rememberSetup(values, game);
    return { number: issue.number, url: `https://github.com/${repository}/issues/${issue.number}` };
  }

  return Object.freeze({ claimReturn, start, finish, session, defaults, publish });
})();
