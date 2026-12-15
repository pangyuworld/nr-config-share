"use strict";

window.PostLikes = (() => {
  const config = window.ISSUES_CONFIG ?? {};
  const maxAge = 60_000;
  const rateMessage = "GitHub 请求过于频繁，请稍后再试。";
  const states = new Map();
  const requests = new Map();
  const retryAt = new Map();
  const observers = new Set();
  const validCount = value => Number.isSafeInteger(value) && value >= 0;
  const recent = state => state && Date.now() - state.time < maxAge;
  const isRateLimit = error => error.status === 429 || error.code === "rate_limited";
  const waitTime = session => Math.max(0, (retryAt.get(session) ?? 0) - Date.now());

  function authUrl(value) {
    try {
      const url = new URL(value);
      if (url.protocol === "https:" && !url.username && !url.password && !url.search && !url.hash) {
        return url.origin + url.pathname.replace(/\/+$/, "");
      }
    } catch {
      // The same feature can be disabled by omitting the authorization service.
    }
    return "";
  }

  const base = authUrl(config.authApi) || authUrl(config.authPreviewApi);
  let capability;

  function ready() {
    if (!base) return Promise.resolve(false);
    capability ??= fetch(`${base}/health`, {
      credentials: "omit", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(7_000),
    }).then(async response => {
      if (!response.ok) return false;
      const data = await response.json();
      return data?.configured === true && data.postLikes === true;
    }).catch(() => false);
    return capability;
  }

  function getSession(repo = config.owner + "/" + config.repo) {
    try {
      const entry = JSON.parse(sessionStorage.getItem(`issue-auth:${repo}:session`));
      return base && entry?.base === base && typeof entry.login === "string" && entry.login && typeof entry.session === "string" &&
        Number.isFinite(entry.expires_at) && entry.expires_at * 1000 > Date.now() ? entry.session : "";
    } catch {
      return "";
    }
  }

  function count(issueNumber, fallback = 0) {
    const state = states.get(issueNumber);
    return recent(state) ? state.count : validCount(fallback) ? fallback : 0;
  }

  async function request(issueNumber, session, input) {
    const response = await fetch(`${base}/issues/${issueNumber}/like`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${session}` },
      body: JSON.stringify(input),
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(55_000),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      throw Object.assign(new Error("Like request failed"), {
        status: response.status, code: data?.error, retryAfter: data?.retry_after,
      });
    }
    if (!validCount(data?.count) || typeof data.liked !== "boolean" || typeof data.target !== "string" || !data.target) {
      throw new Error("Invalid like response");
    }
    return { count: data.count, liked: data.liked, target: data.target, session, time: Date.now() };
  }

  function run(issueNumber, session, input) {
    const running = requests.get(issueNumber);
    if (running?.session === session) return running.promise;
    const current = { session };
    current.promise = request(issueNumber, session, input).then(state => {
      if (requests.get(issueNumber) === current) states.set(issueNumber, state);
      return state;
    }).catch(error => {
      if (isRateLimit(error)) {
        const seconds = Number.isSafeInteger(error.retryAfter) && error.retryAfter > 0 ? error.retryAfter : 60;
        retryAt.set(session, Math.max(retryAt.get(session) ?? 0, Date.now() + seconds * 1000));
      }
      throw error;
    }).finally(() => {
      if (requests.get(issueNumber) === current) requests.delete(issueNumber);
    });
    requests.set(issueNumber, current);
    return current.promise;
  }

  function mount(container, { issueNumber, count: initialCount, getSession: sessionFor = getSession, login, onChange }) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "post-like-button";
    const status = document.createElement("span");
    status.className = "post-like-status";
    status.setAttribute("role", "status");
    container.replaceChildren(button, status);
    container.hidden = true;
    let state;
    let session;
    let expiredSession;
    let total = count(issueNumber, initialCount);
    let busy = false;
    let enabled = false;
    let unavailable = false;
    let closed = false;
    let retryDesired;
    let retryTimer;

    function draw() {
      clearTimeout(retryTimer);
      const waiting = waitTime(session);
      if (waiting) {
        status.textContent = rateMessage;
        retryTimer = setTimeout(draw, Math.min(waiting, 2_147_483_647));
      } else if (status.textContent === rateMessage) {
        status.textContent = "";
      }
      button.textContent = `👍 ${state?.liked ? "已点赞" : "点赞"} ${total}`;
      button.setAttribute("aria-label", `${state?.liked ? "已点赞" : "点赞"}，${total} 个赞`);
      button.setAttribute("aria-pressed", String(Boolean(state?.liked)));
      button.setAttribute("aria-disabled", String(busy || unavailable || waiting > 0));
      button.title = session ? "" : "使用 GitHub 登录后点赞";
    }

    function apply(next) {
      state = next;
      total = next.count;
      onChange?.(total);
    }

    async function update(input) {
      const active = session;
      const write = typeof input.liked === "boolean";
      busy = true;
      status.textContent = "";
      draw();
      try {
        const next = await run(issueNumber, active, input);
        if (closed || session !== active) return;
        apply(next);
        retryDesired = undefined;
      } catch (error) {
        if (closed || session !== active) return;
        if (error.status === 401 || error.code === "auth_required") {
          expiredSession = active;
          session = "";
          state = undefined;
          retryDesired = undefined;
          status.textContent = "GitHub 登录已过期，请重新登录后操作。";
        } else if (isRateLimit(error)) {
          status.textContent = rateMessage;
        } else if (error.status === 404 || error.code === "issue_unavailable") {
          unavailable = true;
          status.textContent = "当前帖子暂不可点赞。";
        } else {
          retryDesired = write ? input.liked : undefined;
          status.textContent = write ? "暂时无法确认点赞结果，请重试。" : "暂时无法读取点赞状态，请重试。";
        }
      } finally {
        if (!closed && (session === active || (!session && expiredSession === active))) {
          busy = false;
          draw();
        }
      }
    }

    function refreshSession() {
      if (!enabled) return;
      const supplied = sessionFor() || "";
      const current = supplied === expiredSession ? "" : supplied;
      if (current === session) return;
      session = current;
      state = undefined;
      retryDesired = undefined;
      busy = false;
      status.textContent = unavailable ? "站内点赞暂不可用。" : "";
      const saved = states.get(issueNumber);
      if (!unavailable && session && recent(saved) && saved.session === session) apply(saved);
      draw();
      if (!unavailable && session && !state && !waitTime(session)) update({});
    }

    button.addEventListener("click", () => {
      if (!enabled || busy || unavailable) return;
      refreshSession();
      if (!session) {
        login?.();
        return;
      }
      if (waitTime(session)) {
        draw();
        return;
      }
      if (busy) return;
      if (state) update({ liked: retryDesired ?? !state.liked, target: state.target });
      else update({});
    });
    observers.add(refreshSession);
    ready().then(available => {
      if (closed || !available) return;
      enabled = true;
      container.hidden = false;
      refreshSession();
    });
    return () => {
      closed = true;
      clearTimeout(retryTimer);
      observers.delete(refreshSession);
      container.replaceChildren();
    };
  }

  return Object.freeze({
    mount, count, getSession, ready,
    sessionChanged: () => observers.forEach(refresh => refresh()),
  });
})();
