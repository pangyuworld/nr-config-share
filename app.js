"use strict";

const elements = Object.fromEntries([
  "repo-name", "repo-link", "reload", "issue-list", "list-status", "load-more",
  "compose-form", "issue-title", "issue-body", "submit-issue", "submit-status",
  "github-login", "github-logout", "github-auth-status", "compose-help",
  "tag-filters", "preset-tags", "related-game", "custom-tags", "tag-error",
].map((id) => [id, document.getElementById(id)]));

const apiOrigin = "https://api.github.com";
const apiVersion = "2026-03-10";
const pageSize = 20;
const dateFormat = new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium" });
const syncTimeFormat = new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short" });
const renderedIssues = new Set();
const recentIssues = new Map();
const issueMetadata = new WeakMap();
const postTags = window.PostTags;
const presetTags = postTags.PRESETS;
const presetKeys = new Set(presetTags.map(postTags.tagKey));
const presetInputs = [];
const tagButtons = new Map();
const customTagFilter = document.createElement("select");
const discoveredTags = new Map();
let activeTag = "";
const target = resolveRepository();
const authStorage = `issue-auth:${target?.slug}`;
const productionAuthBase = parseAuthBase(window.ISSUES_CONFIG?.authApi);
const authBase = productionAuthBase || parseAuthBase(window.ISSUES_CONFIG?.authPreviewApi);
let githubSession;
let authBusy = false;
let listRequest;
let publicSnapshot;
let nextPage = 1;
let posting = false;

function resolveRepository() {
  const config = window.ISSUES_CONFIG ?? {};
  const owner = String(config.owner ?? "").trim();
  const repo = String(config.repo ?? "").trim();
  if (owner || repo) return makeRepository(owner, repo);

  const host = /^([a-z0-9-]+)\.github\.io$/i.exec(location.hostname);
  if (!host) return null;

  const project = location.pathname.split("/")[1];
  try {
    const inferred = project && location.pathname !== "/index.html" ? decodeURIComponent(project) : location.hostname;
    return makeRepository(host[1], inferred);
  } catch {
    return null;
  }
}

function makeRepository(owner, repo) {
  if (!/^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/i.test(owner)
      || !/^[\w.-]{1,100}$/.test(repo) || repo === "." || repo === "..") {
    return null;
  }
  const slug = `${owner}/${repo}`;
  return { slug, web: `https://github.com/${slug}`, issues: `/repos/${slug}/issues` };
}

function parseAuthBase(base) {
  if (!base) return "";
  try {
    const url = new URL(base);
    if (url.protocol === "https:" && !url.username && !url.password
        && !url.search && !url.hash) return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
  } catch {
    // The GitHub App can be enabled after deploying the authorization service.
  }
  return "";
}

async function requestIssues(path, signal) {
  const headers = { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": apiVersion };

  let response;
  try {
    response = await fetch(`${apiOrigin}${path}`, {
      headers,
      signal,
      credentials: "omit",
      redirect: "error",
      cache: "no-store",
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error("无法连接 GitHub API。请检查网络和 config.js 中的仓库地址。");
  }
  if (!response.ok) throw new Error(responseMessage(response));
  return { data: await response.json(), link: response.headers.get("link") ?? "" };
}

function responseMessage(response) {
  if (response.status === 429 || response.headers.get("x-ratelimit-remaining") === "0") {
    return "GitHub API 请求已达限额，请稍后重试。";
  }
  switch (response.status) {
    case 403: return "GitHub 拒绝了请求。请检查目标仓库是否公开。";
    case 404: return "GitHub 找不到仓库或资源。请核对仓库地址并确认仓库已公开。";
    case 410: return "目标仓库未启用 Issues。请在仓库设置中启用。";
    default: return `GitHub API 请求失败（HTTP ${response.status}），请稍后重试。`;
  }
}

function setStatus(id, message, isError = false) {
  const element = elements[id];
  element.textContent = message;
  element.classList.toggle("error", isError);
  return element;
}

function makeText(tag, className, value) {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = value;
  return element;
}

function makeLink(className, label, href) {
  const anchor = makeText("a", className, label);
  anchor.href = href;
  anchor.target = "_blank";
  anchor.rel = "noopener noreferrer";
  return anchor;
}

function issueUrl(number) {
  return `${target.web}/issues/${number}`;
}

function readIssueMetadata(issue) {
  if (!issueMetadata.has(issue)) {
    const parsed = postTags.parseFrontMatter(issue.body);
    const githubTags = Array.isArray(issue.labels)
      ? issue.labels.map((label) => typeof label === "string" ? label : label?.name)
      : [];
    const tags = postTags.uniqueTags([...parsed.tags, ...githubTags]);
    issueMetadata.set(issue, { body: parsed.body, game: parsed.game, tags, keys: new Set(tags.map(postTags.tagKey)) });
  }
  return issueMetadata.get(issue);
}

function setTagKind(element, name) {
  const index = presetTags.indexOf(name);
  if (index >= 0) element.dataset.tagKind = index === 0 ? "style" : "discussion";
}

function collectTags(issues, catalog = new Map()) {
  for (const issue of issues) {
    for (const tag of readIssueMetadata(issue).tags) {
      const key = postTags.tagKey(tag);
      if (!catalog.has(key)) catalog.set(key, tag);
    }
  }
  return catalog;
}

function matchesTag(issue, key = postTags.tagKey(activeTag)) {
  return !key || readIssueMetadata(issue).keys.has(key);
}

function currentTagKey(catalog, recent = []) {
  const key = postTags.tagKey(activeTag);
  if (key && !presetKeys.has(key) && !catalog.has(key) && !recent.some((issue) => matchesTag(issue, key))) {
    activeTag = "";
    return "";
  }
  return key;
}

function selectTag(name) {
  if (postTags.tagKey(name) === postTags.tagKey(activeTag)) return;
  activeTag = name;
  updateTagFilters();
  loadIssues();
}

function updateTagFilters() {
  const activeKey = postTags.tagKey(activeTag);
  for (const [key, button] of tagButtons) button.setAttribute("aria-pressed", String(activeKey === key));

  const customTags = new Map(publicSnapshot?.tags ?? discoveredTags);
  collectTags(recentIssues.values(), customTags);
  const customSelected = activeKey && !presetKeys.has(activeKey);
  const extras = [...customTags]
    .filter(([key]) => !presetKeys.has(key))
    .sort(([, a], [, b]) => a.localeCompare(b, "zh-CN"));
  customTagFilter.replaceChildren(new Option("自定义标签", ""), ...extras.map(([key, name]) => new Option(name, key)));
  customTagFilter.value = customSelected ? activeKey : "";
  customTagFilter.hidden = !extras.length;
}

function initializeTagControls() {
  for (const name of ["", ...presetTags]) {
    const filter = makeText("button", "tag-filter", name || "全部");
    filter.type = "button";
    filter.disabled = !target;
    setTagKind(filter, name);
    filter.addEventListener("click", () => selectTag(name));
    tagButtons.set(postTags.tagKey(name), filter);
    elements["tag-filters"].append(filter);
  }
  customTagFilter.className = "control tag-select";
  customTagFilter.setAttribute("aria-label", "按自定义标签筛选");
  customTagFilter.addEventListener("change", () => {
    selectTag(customTagFilter.value ? customTagFilter.selectedOptions[0].text : "");
  });
  elements["tag-filters"].append(customTagFilter);
  updateTagFilters();

  for (const name of presetTags) {
    const input = document.createElement("input");
    input.type = "checkbox";
    input.value = name;
    const label = document.createElement("label");
    label.className = "preset-tag";
    setTagKind(label, name);
    label.append(input, makeText("span", "", name));
    elements["preset-tags"].append(label);
    presetInputs.push(input);
  }
}

function isOpenPost(issue) {
  return issue?.state === "open" && Number.isSafeInteger(issue.number) && !("pull_request" in issue);
}

function renderIssue(issue) {
  const card = document.createElement("details");
  card.className = "issue";

  const summary = document.createElement("summary");
  summary.className = "issue-summary";
  const main = document.createElement("span");
  main.className = "issue-main";
  const created = new Date(issue.created_at);
  const metadata = [`#${issue.number}`, issue.user?.login, Number.isNaN(created.getTime()) ? "" : dateFormat.format(created)]
    .filter(Boolean).join(" · ");
  main.append(makeText("span", "issue-title", issue.title), makeText("span", "issue-meta", metadata));
  const post = readIssueMetadata(issue);
  if (post.game) main.append(makeText("span", "issue-game", `相关游戏 · ${post.game}`));
  if (post.tags.length) {
    const labels = document.createElement("span");
    labels.className = "issue-labels";
    for (const tag of post.tags) {
      const label = makeText("span", "issue-label", tag);
      setTagKind(label, tag);
      labels.append(label);
    }
    main.append(labels);
  }
  summary.append(
    main,
    makeText("span", "issue-state is-open", "开放"),
  );

  const detail = document.createElement("div");
  detail.className = "issue-detail";
  const content = document.createElement("div");
  content.className = "issue-body markdown-body";
  detail.append(content, makeLink("issue-link", "在 GitHub 查看", issueUrl(issue.number)));
  card.append(summary, detail);
  card.addEventListener("toggle", () => {
    if (!card.open || content.hasChildNodes()) return;
    if (!post.body.trim()) content.textContent = "这篇帖子没有正文。";
    else postTags.renderMarkdown(content, post.body);
  });
  return card;
}

async function readPublicSnapshot(signal, refresh) {
  if (!refresh && publicSnapshot) return publicSnapshot;

  const url = `https://raw.githubusercontent.com/${target.slug}/refs/heads/issue-data/issues.json`;
  try {
    const response = await fetch(url, { signal, credentials: "omit", redirect: "error", cache: refresh ? "no-cache" : "default" });
    if (!response.ok) return publicSnapshot;

    const snapshot = await response.json();
    const syncedAt = new Date(snapshot.synced_at);
    if (snapshot.repository?.toLowerCase() !== target.slug.toLowerCase()
        || !Array.isArray(snapshot.issues) || !snapshot.issues.every((issue) => Number.isSafeInteger(issue?.number))
        || Number.isNaN(syncedAt.getTime())) {
      return publicSnapshot;
    }

    if (signal.aborted || (publicSnapshot && syncedAt < publicSnapshot.syncedAt)) return publicSnapshot;

    if (recentIssues.size) {
      const knownIssues = new Set(snapshot.issues.map((issue) => issue.number));
      for (const [number, issue] of recentIssues) {
        if (knownIssues.has(number) || Date.parse(issue.created_at) <= syncedAt.getTime()) recentIssues.delete(number);
      }
    }
    const issues = snapshot.issues.filter(isOpenPost);
    publicSnapshot = { issues, tags: collectTags(issues), syncedAt };
  } catch (error) {
    if (error.name === "AbortError") throw error;
  }
  return publicSnapshot;
}

async function getIssuePage(page, signal, refresh) {
  if (window.ISSUES_CONFIG?.publicSnapshot) {
    const snapshot = await readPublicSnapshot(signal, refresh);
    if (signal.aborted) return { data: [], hasMore: false };
    if (snapshot) {
      const recent = Array.from(recentIssues.values()).reverse();
      const tagKey = currentTagKey(snapshot.tags, recent);
      const issues = [...recent, ...snapshot.issues].filter((issue) => matchesTag(issue, tagKey));
      const offset = (page - 1) * pageSize;
      return { data: issues.slice(offset, offset + pageSize), hasMore: offset + pageSize < issues.length, syncedAt: snapshot.syncedAt };
    }
  }

  const params = new URLSearchParams({ state: "open", per_page: String(pageSize), page: String(page) });
  const { data, link } = await requestIssues(`${target.issues}?${params}`, signal);
  if (signal.aborted) return { data: [], hasMore: false };
  const issues = data.filter(isOpenPost);
  recentIssues.clear();
  collectTags(issues, discoveredTags);
  const tagKey = currentTagKey(discoveredTags);
  const filtered = issues.filter((issue) => matchesTag(issue, tagKey));
  return { data: filtered, hasMore: /;\s*rel="next"/.test(link) };
}

async function loadIssues(reset = true, refresh = false) {
  if (!target) return;
  if (refresh) {
    recentIssues.clear();
    if (!publicSnapshot) {
      discoveredTags.clear();
      if (!presetKeys.has(postTags.tagKey(activeTag))) activeTag = "";
    }
  }
  if (reset) {
    listRequest?.abort();
    renderedIssues.clear();
    elements["issue-list"].replaceChildren();
    nextPage = 1;
  } else if (listRequest || !nextPage) {
    return;
  }

  const controller = new AbortController();
  listRequest = controller;
  elements["issue-list"].setAttribute("aria-busy", "true");
  elements["load-more"].hidden = true;
  setStatus("list-status", "正在加载帖子…");

  try {
    const { data, hasMore, syncedAt } = await getIssuePage(nextPage, controller.signal, refresh);
    if (controller.signal.aborted) return;
    updateTagFilters();

    const cards = document.createDocumentFragment();
    for (const issue of data) {
      if (renderedIssues.has(issue.number)) continue;
      renderedIssues.add(issue.number);
      cards.append(renderIssue(issue));
    }
    elements["issue-list"].append(cards);
    nextPage = hasMore ? nextPage + 1 : 0;
    elements["load-more"].hidden = nextPage === 0;
    const emptyMessage = nextPage ? "当前页没有匹配的帖子，可以继续加载。" : "当前筛选下没有帖子。";
    const messages = [];
    if (!renderedIssues.size) messages.push(emptyMessage);
    if (syncedAt) messages.push(`列表更新于 ${syncTimeFormat.format(syncedAt)}`);
    setStatus("list-status", messages.join(" "));
  } catch (error) {
    if (controller.signal.aborted) return;
    if (reset) {
      for (const issue of Array.from(recentIssues.values()).reverse()) {
        if (!matchesTag(issue)) continue;
        renderedIssues.add(issue.number);
        elements["issue-list"].append(renderIssue(issue));
      }
    }
    updateTagFilters();
    const status = setStatus("list-status", `${error.message} `, true);
    status.append(makeLink("issue-link", "在 GitHub 查看 Issues", `${target.web}/issues`));
    elements["load-more"].hidden = reset;
  } finally {
    if (listRequest === controller) {
      listRequest = undefined;
      elements["issue-list"].removeAttribute("aria-busy");
    }
  }
}

function readAuthStorage(key) {
  try {
    return JSON.parse(sessionStorage.getItem(`${authStorage}:${key}`));
  } catch {
    return null;
  }
}

function clearAuthStorage(key) {
  try {
    sessionStorage.removeItem(`${authStorage}:${key}`);
  } catch {
    // Storage can be disabled by the browser.
  }
}

function activeSession(entry) {
  return entry?.base === authBase && typeof entry.session === "string" && entry.session.length > 0
    && typeof entry.login === "string" && entry.login.length > 0
    && Number.isFinite(entry.expires_at) && entry.expires_at * 1000 > Date.now();
}

function updateAuthControls() {
  const enabled = Boolean(authBase && target);
  elements["github-login"].hidden = !enabled || Boolean(githubSession);
  elements["github-login"].disabled = authBusy;
  elements["github-logout"].hidden = !enabled || !githubSession;
  elements["github-logout"].disabled = posting;
  elements["github-auth-status"].hidden = !enabled || !githubSession;
  setStatus("github-auth-status", githubSession ? `已登录 ${githubSession.login}` : "");

  let help = target ? authMessage("not_configured") : "";
  if (enabled) {
    help = githubSession
      ? `将以 ${githubSession.login} 的 GitHub 身份提交。`
      : "首次提交需授权 GitHub，授权后会保留草稿。";
    if (!productionAuthBase) help = `站内提交测试中。${help}`;
  }
  elements["submit-issue"].disabled = !enabled || posting || authBusy;
  elements["compose-help"].textContent = help;
  elements["compose-help"].hidden = !help;
}

function clearGitHubSession() {
  githubSession = undefined;
  clearAuthStorage("session");
  updateAuthControls();
}

function base64Url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function captureDraft() {
  return {
    title: elements["issue-title"].value,
    body: elements["issue-body"].value,
    selectedTags: presetInputs.filter((input) => input.checked).map((input) => input.value),
    game: elements["related-game"].value,
    customTags: elements["custom-tags"].value,
  };
}

function restoreDraft(draft) {
  elements["issue-title"].value = draft?.title ?? "";
  elements["issue-body"].value = draft?.body ?? "";
  elements["related-game"].value = draft?.game ?? "";
  elements["custom-tags"].value = draft?.customTags ?? "";
  const selected = Array.isArray(draft?.selectedTags) ? draft.selectedTags : [];
  for (const input of presetInputs) input.checked = selected.includes(input.value);
}

async function startGitHubLogin() {
  if (!authBase || !target || authBusy || posting) return;
  authBusy = true;
  updateAuthControls();

  try {
    const verifier = base64Url(crypto.getRandomValues(new Uint8Array(32)));
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
    const data = await requestAuth("/auth/start", { challenge: base64Url(new Uint8Array(digest)) });
    let authorizeUrl;
    try {
      authorizeUrl = new URL(data?.authorize_url);
    } catch {
      throw new Error(authMessage("login_failed"));
    }
    const state = data?.state;
    const urlStates = authorizeUrl.searchParams.getAll("state");
    if (authorizeUrl.origin !== "https://github.com" || authorizeUrl.pathname !== "/login/oauth/authorize"
        || authorizeUrl.username || authorizeUrl.password || authorizeUrl.hash
        || typeof state !== "string" || !state.trim() || urlStates.length !== 1 || urlStates[0] !== state) {
      throw new Error(authMessage("login_failed"));
    }
    const draft = captureDraft();
    try {
      sessionStorage.setItem(`${authStorage}:pending`, JSON.stringify({ base: authBase, state, verifier, draft }));
    } catch {
      throw new Error("无法保存登录状态。请允许此站点使用会话存储后重试。");
    }
    location.assign(authorizeUrl.href);
  } catch (error) {
    clearAuthStorage("pending");
    authBusy = false;
    updateAuthControls();
    setStatus("submit-status", error.message, true);
  }
}

async function requestAuth(path, body, session) {
  const headers = { "Content-Type": "application/json" };
  if (session) headers.Authorization = `Bearer ${session}`;

  let response;
  try {
    response = await fetch(`${authBase}${path}`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      credentials: "omit",
      redirect: "error",
      cache: "no-store",
    });
  } catch {
    throw new Error(path === "/issues" ? "暂时无法确认提交结果。请先到 GitHub 查看是否已创建，再重试。" : "无法连接 GitHub 登录服务。请稍后重试。");
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && session) clearGitHubSession();
    throw new Error(authMessage(response.status === 401 && session ? "auth_required" : data?.error));
  }
  return data;
}

function authMessage(code) {
  switch (code) {
    case "not_configured": return "站内提交暂不可用，GitHub 登录服务尚未配置。";
    case "auth_required": return "GitHub 登录已过期。请重新登录后提交。";
    case "access_denied": return "GitHub 授权未完成。请重新登录后提交。";
    case "invalid_issue": return "GitHub 未接受这条 Issue。请检查标题和正文。";
    case "repository_unavailable": return "当前仓库无法通过此站点提交 Issue。";
    case "rate_limited": return "GitHub 请求过于频繁。请稍后再试。";
    case "upstream_error": return "GitHub 暂时无法处理请求。请检查是否已创建，再重试。";
    default: return "GitHub 登录或提交未完成。请重试。";
  }
}

async function initializeAuth() {
  const callbackUrl = new URL(location.href);
  const { searchParams } = callbackUrl;
  const returned = searchParams.has("code") || (searchParams.has("state") && searchParams.has("error"));
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const providerError = searchParams.get("error");
  if (returned) {
    for (const key of ["code", "state", "error", "error_description", "error_uri"]) searchParams.delete(key);
    history.replaceState(null, "", callbackUrl.href);
  }
  if (!authBase || !target) return;

  const saved = readAuthStorage("session");
  if (activeSession(saved)) githubSession = saved;
  else clearAuthStorage("session");
  updateAuthControls();
  if (!returned) return;

  const pending = readAuthStorage("pending");
  clearAuthStorage("pending");
  if (pending?.base !== authBase || !state || pending.state !== state || typeof pending.verifier !== "string") {
    setStatus("submit-status", "请在发起 GitHub 登录的标签页完成授权。", true);
    return;
  }
  restoreDraft(pending.draft);
  if (providerError || !code) {
    setStatus("submit-status", authMessage(providerError), true);
    return;
  }

  authBusy = true;
  setPosting(true);
  setStatus("submit-status", "正在完成 GitHub 登录…");
  try {
    const data = await requestAuth("/auth/session", { code, state, verifier: pending.verifier });
    const entry = { base: authBase, session: data?.session, login: data?.login, expires_at: data?.expires_at };
    if (!activeSession(entry)) throw new Error(authMessage("login_failed"));
    githubSession = entry;
    try {
      sessionStorage.setItem(`${authStorage}:session`, JSON.stringify(entry));
    } catch {
      // The current page can still use the in-memory session.
    }
    setStatus("submit-status", "已登录 GitHub。检查内容后即可提交。");
  } catch (error) {
    setStatus("submit-status", error.message, true);
  } finally {
    authBusy = false;
    setPosting(false);
    if (elements["issue-title"].value) elements["submit-issue"].focus();
  }
}

function readDraft() {
  const title = elements["issue-title"];
  title.setCustomValidity(title.value.trim() ? "" : "请输入帖子标题。");
  if (!elements["compose-form"].reportValidity()) return null;
  const draft = captureDraft();
  let body;
  try {
    body = postTags.formatIssueBody(draft.body, draft.selectedTags, draft.customTags, draft.game);
  } catch (error) {
    setStatus("tag-error", error.message, true);
    return null;
  }
  setStatus("tag-error", "");
  if (body.length > elements["issue-body"].maxLength) {
    setStatus("submit-status", "正文和标签合计过长。请缩短正文后再提交。", true);
    elements["issue-body"].focus();
    return null;
  }
  return { title: draft.title.trim(), body };
}

function setPosting(value) {
  posting = value;
  for (const id of ["issue-title", "issue-body", "related-game", "custom-tags"]) elements[id].disabled = value;
  for (const input of presetInputs) input.disabled = value;
  updateAuthControls();
}

async function submitIssue(event) {
  event.preventDefault();
  if (!authBase || !target || posting || authBusy) return;
  setStatus("submit-status", "");
  const draft = readDraft();
  if (!draft) return;
  if (githubSession && !activeSession(githubSession)) clearGitHubSession();
  if (!githubSession) {
    startGitHubLogin();
    return;
  }

  setPosting(true);
  setStatus("submit-status", "正在提交…");
  try {
    const data = await requestAuth("/issues", draft, githubSession.session);
    if (!Number.isSafeInteger(data?.number) || data.number < 1) throw new Error(authMessage("upstream_error"));
    if (isOpenPost(data)) recentIssues.set(data.number, data);
    elements["compose-form"].reset();
    const status = setStatus("submit-status", "已创建 ");
    status.append(makeLink("issue-link", `Issue #${data.number}`, issueUrl(data.number)));
    if (!matchesTag(data)) activeTag = "";
    loadIssues();
  } catch (error) {
    setStatus("submit-status", error.message, true);
  } finally {
    setPosting(false);
  }
}

elements["github-login"].addEventListener("click", startGitHubLogin);
elements["github-logout"].addEventListener("click", () => {
  clearGitHubSession();
  setStatus("submit-status", "已退出本站的 GitHub 登录。");
});
window.addEventListener("pageshow", (event) => {
  if (event.persisted && authBusy && !posting) {
    authBusy = false;
    updateAuthControls();
  }
});
elements.reload.addEventListener("click", () => loadIssues(true, true));
elements["load-more"].addEventListener("click", () => loadIssues(false));
elements["issue-title"].addEventListener("input", () => elements["issue-title"].setCustomValidity(""));
for (const id of ["preset-tags", "related-game", "custom-tags", "issue-body"]) {
  elements[id].addEventListener("input", () => setStatus("tag-error", ""));
}
elements["compose-form"].addEventListener("submit", submitIssue);

initializeTagControls();
if (target) {
  elements["repo-name"].textContent = target.slug;
  elements["repo-link"].href = target.web;
  elements["repo-link"].hidden = false;
  elements.reload.disabled = false;
  setPosting(false);
} else {
  elements.reload.disabled = true;
  setPosting(true);
  setStatus("list-status", "请在 config.js 中填写 owner 和 repo 后重新加载页面。", true);
}

initializeAuth();
if (target) loadIssues();
