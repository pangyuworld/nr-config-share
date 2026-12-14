"use strict";

const elements = Object.fromEntries([
  "repo-name", "repo-link", "state-filter", "reload", "issue-list", "list-status", "load-more",
  "compose-form", "issue-title", "issue-body", "submit-issue", "github-submit", "submit-status",
  "token-toggle", "token-panel", "token-form", "token-input", "token-status", "token-message",
  "token-save", "token-clear", "token-close",
].map((id) => [id, document.getElementById(id)]));

const apiOrigin = "https://api.github.com";
const apiVersion = "2026-03-10";
const pageSize = 20;
const dateFormat = new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium" });
const syncTimeFormat = new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short" });
const renderedIssues = new Set();
const target = resolveRepository();
let credential = "";
let listRequest;
let publicSnapshot;
let verification;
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

async function request(path, { token = credential, signal, body } = {}) {
  const headers = { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": apiVersion };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers["Content-Type"] = "application/json";

  let response;
  try {
    response = await fetch(`${apiOrigin}${path}`, {
      method: body ? "POST" : "GET",
      headers,
      body: body ? JSON.stringify(body) : undefined,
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
    return "GitHub API 请求已达限额，请稍后重试。公开仓库也可以设置个人令牌后再试。";
  }
  switch (response.status) {
    case 401: return "GitHub 令牌无效或已过期。请在令牌设置中更新。";
    case 403: return "GitHub 拒绝了请求。请检查令牌对目标仓库的访问权限。";
    case 404: return "GitHub 找不到仓库或资源。请核对仓库地址和令牌的访问权限。";
    case 410: return "目标仓库未启用 Issues。请在仓库设置中启用。";
    case 422: return "GitHub 未接受这条 Issue。请检查内容或稍后重试。";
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

function renderIssue(issue) {
  const isOpen = issue.state === "open";
  const card = document.createElement("details");
  card.className = "issue";

  const summary = document.createElement("summary");
  summary.className = "issue-summary";
  summary.append(
    makeText("span", "issue-number", `#${issue.number}`),
    makeText("span", "issue-title", issue.title),
    makeText("span", `issue-state ${isOpen ? "is-open" : "is-closed"}`, isOpen ? "开放" : "已关闭"),
  );

  const detail = document.createElement("div");
  detail.className = "issue-detail";
  const created = new Date(issue.created_at);
  const metadata = [issue.user?.login, Number.isNaN(created.getTime()) ? "" : dateFormat.format(created)]
    .filter(Boolean).join(" · ");
  if (metadata) detail.append(makeText("p", "issue-meta", metadata));
  if (issue.labels?.length) {
    const labels = document.createElement("div");
    labels.className = "issue-labels";
    for (const label of issue.labels) {
      labels.append(makeText("span", "issue-label", typeof label === "string" ? label : label.name));
    }
    detail.append(labels);
  }
  detail.append(
    makeText("pre", "issue-body", issue.body || "此 Issue 没有正文。"),
    makeLink("issue-link", "在 GitHub 查看", issueUrl(issue.number)),
  );
  card.append(summary, detail);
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

    if (signal.aborted) return publicSnapshot;
    publicSnapshot = { issues: snapshot.issues, syncedAt };
  } catch (error) {
    if (error.name === "AbortError") throw error;
  }
  return publicSnapshot;
}

async function getIssuePage(state, page, signal, refresh) {
  if (!credential && window.ISSUES_CONFIG?.publicSnapshot) {
    const snapshot = await readPublicSnapshot(signal, refresh);
    if (snapshot) {
      const issues = state === "all" ? snapshot.issues : snapshot.issues.filter((issue) => issue.state === state);
      const offset = (page - 1) * pageSize;
      return { data: issues.slice(offset, offset + pageSize), hasMore: offset + pageSize < issues.length, syncedAt: snapshot.syncedAt };
    }
  }

  const params = new URLSearchParams({ state, per_page: String(pageSize), page: String(page) });
  const { data, link } = await request(`${target.issues}?${params}`, { signal });
  return { data, hasMore: /;\s*rel="next"/.test(link) };
}

async function loadIssues(reset = true, refresh = false) {
  if (!target) return;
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
  setStatus("list-status", "正在加载 Issue…");

  try {
    const { data, hasMore, syncedAt } = await getIssuePage(elements["state-filter"].value, nextPage, controller.signal, refresh);
    if (controller.signal.aborted) return;

    const cards = document.createDocumentFragment();
    for (const issue of data) {
      if ("pull_request" in issue || renderedIssues.has(issue.number)) continue;
      renderedIssues.add(issue.number);
      cards.append(renderIssue(issue));
    }
    elements["issue-list"].append(cards);
    nextPage = hasMore ? nextPage + 1 : 0;
    elements["load-more"].hidden = nextPage === 0;
    const emptyMessage = nextPage ? "暂未加载到匹配的 Issue，可以继续加载。" : "当前筛选下没有 Issue。";
    const messages = [];
    if (!renderedIssues.size) messages.push(emptyMessage);
    if (syncedAt) messages.push(`列表更新于 ${syncTimeFormat.format(syncedAt)}`);
    setStatus("list-status", messages.join(" "));
  } catch (error) {
    if (controller.signal.aborted) return;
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

function setCredential(token, login) {
  credential = token;
  setStatus("token-status", login ? `已连接 ${login}` : "未设置令牌");
  elements["token-clear"].disabled = !token;
  loadIssues();
}

async function saveToken(event) {
  event.preventDefault();
  if (verification) return;
  const input = elements["token-input"];
  const token = input.value.trim();
  if (!token || /\s/.test(token)) {
    setStatus("token-message", "请输入完整的 GitHub 个人访问令牌。", true);
    return;
  }

  const controller = new AbortController();
  verification = controller;
  elements["token-save"].disabled = true;
  setStatus("token-message", "正在验证令牌…");
  try {
    const { data } = await request("/user", { token, signal: controller.signal });
    if (controller.signal.aborted || !elements["token-panel"].open) return;
    setCredential(token, data.login);
    elements["token-panel"].close();
  } catch (error) {
    if (!controller.signal.aborted) setStatus("token-message", error.message, true);
  } finally {
    if (verification === controller) {
      verification = undefined;
      elements["token-save"].disabled = false;
    }
  }
}

function clearTokenDraft() {
  verification?.abort();
  verification = undefined;
  elements["token-input"].value = "";
  elements["token-save"].disabled = false;
  setStatus("token-message", "");
}

function readDraft() {
  const title = elements["issue-title"];
  title.setCustomValidity(title.value.trim() ? "" : "请输入 Issue 标题。");
  if (!elements["compose-form"].reportValidity()) return null;
  return { title: title.value.trim(), body: elements["issue-body"].value };
}

function openGitHub() {
  if (!target || posting) return;
  const draft = readDraft();
  if (!draft) return;

  const url = new URL(`${target.web}/issues/new`);
  url.searchParams.set("title", draft.title);
  if (draft.body) url.searchParams.set("body", draft.body);
  if (url.href.length > 7500) {
    url.searchParams.delete("body");
    const status = setStatus("submit-status", "正文太长，无法通过链接预填。请先复制正文，再 ");
    status.append(makeLink("issue-link", "去 GitHub 粘贴提交", url.href));
    return;
  }

  window.open(url.href, "_blank", "noopener,noreferrer");
  const status = setStatus("submit-status", "请在 GitHub 确认创建。若新页面未打开，可 ");
  status.append(makeLink("issue-link", "打开提交页", url.href));
}

function setPosting(value) {
  posting = value;
  for (const id of ["issue-title", "issue-body", "submit-issue", "github-submit"]) {
    elements[id].disabled = value;
  }
}

async function submitIssue(event) {
  event.preventDefault();
  if (!target || posting) return;
  const draft = readDraft();
  if (!draft) return;
  if (!credential) {
    setStatus("submit-status", "");
    elements["token-panel"].showModal();
    return;
  }

  setPosting(true);
  setStatus("submit-status", "正在提交…");
  try {
    const { data } = await request(target.issues, { body: draft });
    elements["compose-form"].reset();
    const status = setStatus("submit-status", "已创建 ");
    status.append(makeLink("issue-link", `Issue #${data.number}`, issueUrl(data.number)));
    if (elements["state-filter"].value === "closed") elements["state-filter"].value = "open";
    loadIssues();
  } catch (error) {
    setStatus("submit-status", error.message, true);
  } finally {
    setPosting(false);
  }
}

elements["token-toggle"].addEventListener("click", () => elements["token-panel"].showModal());
elements["token-close"].addEventListener("click", () => elements["token-panel"].close());
elements["token-panel"].addEventListener("close", clearTokenDraft);
elements["token-form"].addEventListener("submit", saveToken);
elements["token-clear"].disabled = true;
elements["token-clear"].addEventListener("click", () => {
  setCredential("", "");
  elements["token-panel"].close();
});
elements["state-filter"].addEventListener("change", () => loadIssues());
elements.reload.addEventListener("click", () => loadIssues(true, true));
elements["load-more"].addEventListener("click", () => loadIssues(false));
elements["issue-title"].addEventListener("input", () => elements["issue-title"].setCustomValidity(""));
elements["compose-form"].addEventListener("submit", submitIssue);
elements["github-submit"].addEventListener("click", openGitHub);

if (target) {
  elements["repo-name"].textContent = target.slug;
  elements["repo-link"].href = target.web;
  elements["repo-link"].hidden = false;
  elements.reload.disabled = false;
  elements["state-filter"].disabled = false;
  setPosting(false);
  loadIssues();
} else {
  elements.reload.disabled = true;
  elements["state-filter"].disabled = true;
  setPosting(true);
  setStatus("list-status", "请在 config.js 中填写 owner 和 repo 后重新加载页面。", true);
}
