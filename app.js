"use strict";

const elements = Object.fromEntries([
  "repo-name", "repo-link", "reload", "issue-list", "list-status", "load-more",
  "compose-form", "issue-title", "issue-body", "submit-issue", "submit-status",
  "github-login", "github-logout", "github-auth-status", "compose-help",
  "tag-filters", "preset-tags", "related-game", "custom-tags", "tag-error", "style-code-field", "style-code",
  "setup-field", "setup-status", "setup-inputs", "omit-setup",
  "compose", "compose-shortcut", "auth-test", "auth-test-region", "auth-test-status",
  "site-nav", "community-heading", "issues-heading", "compose-heading", "public-feedback",
].map((id) => [id, document.getElementById(id)]));

const apiOrigin = "https://api.github.com";
const apiVersion = "2026-03-10";
const pageSize = 20;
const commentPageSize = 20;
const maxCommentLength = 65536;
const dateFormat = new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium" });
const syncTimeFormat = new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short" });
const renderedIssues = new Set();
const recentIssues = new Map();
const recentComments = new Map();
const commentDrafts = new Map();
const commentViews = new Map();
const sendingComments = new Set();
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
const { setupFields } = window.NRData;
const setupStorage = `issue-setup:${target?.slug}:v1`;
const setupInputs = new Map();
let versions = new Map();
let setupGame = "";
const authTestRegions = {
  hk: { label: "香港", configKey: "authHongKongApi" },
  "sh-test": { label: "上海", configKey: "authPreviewApi" },
};
const authStoragePrefix = `issue-auth:${target?.slug}`;
const authTestRegion = resolveAuthTestRegion();
const authStorage = authTestRegion ? `${authStoragePrefix}:${authTestRegion}` : authStoragePrefix;
const productionAuthBase = parseAuthBase(window.ISSUES_CONFIG?.authApi);
const authTestService = authTestRegions[authTestRegion];
const authBase = authTestService ? parseAuthBase(window.ISSUES_CONFIG?.[authTestService.configKey])
  : productionAuthBase || parseAuthBase(window.ISSUES_CONFIG?.authPreviewApi);
const canPost = Boolean(authBase && target && !authTestRegion);
const feedbackTitlePrefix = "[平台反馈] ";
const feedbackBoard = !authTestRegion && selectedBoard() === "feedback";
const entryName = feedbackBoard ? "留言" : "帖子";
let githubSession;
let authBusy = false;
let returningComment;
let returningLike;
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

function resolveAuthTestRegion() {
  const params = new URLSearchParams(location.search);
  const region = params.get("auth-region");
  if (Object.hasOwn(authTestRegions, region)) return region;

  // GitHub returns to the canonical Pages URL. Match the state saved by this tab.
  const state = params.get("state");
  if (!state || (!params.has("code") && !params.has("error"))) return "";
  return Object.keys(authTestRegions).find((name) =>
    readAuthStorage("pending", `${authStoragePrefix}:${name}`)?.state === state) ?? "";
}

function selectedBoard() {
  const params = new URLSearchParams(location.search);
  const state = params.get("state");
  if (state && (params.has("code") || params.has("error"))) {
    const pending = readAuthStorage("pending");
    if (pending?.state === state) return pending.board;
  }
  return params.get("board");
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

function setFeedback(element, message, isError = false) {
  element.textContent = message;
  element.classList.toggle("error", isError);
  return element;
}

function setStatus(id, message, isError = false) {
  return setFeedback(elements[id], message, isError);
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

function isIssueSummary(issue) {
  return Boolean(issue.revision) && !Array.isArray(issue.comments);
}

function readIssueMetadata(issue) {
  if (!issueMetadata.has(issue)) {
    const parsed = feedbackBoard ? { body: postTags.stripFeedbackMarker(issue.body) }
      : isIssueSummary(issue) ? issue : postTags.parseFrontMatter(issue.body);
    const githubTags = !feedbackBoard && Array.isArray(issue.labels)
      ? issue.labels.map((label) => typeof label === "string" ? label : label?.name) : [];
    const tags = postTags.uniqueTags([...(parsed.tags ?? []), ...githubTags]);
    issueMetadata.set(issue, { body: parsed.body, game: parsed.game, setup: parsed.setup, tags, keys: new Set(tags.map(postTags.tagKey)) });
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
  if (feedbackBoard) return;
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
  return issue?.state === "open" && Number.isSafeInteger(issue.number) && issue.number > 0 &&
    typeof issue.title === "string" && !("pull_request" in issue);
}

function isBoardIssue(issue) {
  return isOpenPost(issue) && postTags.isFeedback(issue) === feedbackBoard;
}

function isVisibleComment(comment) {
  return Number.isSafeInteger(comment?.id) && comment.id > 0 && typeof comment.body === "string" && !comment.minimized;
}

function renderComment(number, comment) {
  const entry = document.createElement("article");
  entry.className = "issue-comment";
  const date = new Date(comment.created_at);
  const heading = document.createElement("div");
  heading.className = "comment-meta";
  heading.append(makeText("strong", "comment-author", comment.user?.login || "GitHub 用户"));
  if (!Number.isNaN(date.getTime())) {
    const time = makeLink("comment-time", syncTimeFormat.format(date), `${issueUrl(number)}#issuecomment-${comment.id}`);
    heading.append(time);
  }
  const body = document.createElement("div");
  body.className = "markdown-body";
  postTags.renderMarkdown(body, comment.body);
  entry.append(heading, body);
  return entry;
}

function updateCommentControls(view) {
  const sending = sendingComments.has(view.number);
  view.input.disabled = !canPost || sending;
  view.button.disabled = !canPost || sending || authBusy;
  view.button.textContent = githubSession ? "发布追评" : "登录后追评";
}

function createCommentView(issue, card) {
  const number = issue.number;
  const section = document.createElement("section");
  section.className = "issue-comments";
  const title = makeText("h3", "comments-heading", "追评");
  title.id = `comments-${number}`;
  section.setAttribute("aria-labelledby", title.id);

  const list = document.createElement("div");
  list.className = "comment-list";
  const listStatus = makeText("p", "feedback comment-list-status", "");
  listStatus.setAttribute("role", "status");
  const more = makeText("button", "button comment-more", "加载更多追评");
  more.type = "button";
  more.hidden = true;
  section.append(title, list, listStatus, more);

  const form = document.createElement("form");
  form.className = "comment-form";
  const input = document.createElement("textarea");
  input.id = `comment-body-${number}`;
  input.className = "control comment-body";
  input.rows = 3;
  input.required = true;
  input.maxLength = maxCommentLength;
  input.placeholder = "写下你的追评（支持 Markdown）";
  input.value = commentDrafts.get(number) ?? "";
  const label = makeText("label", "visually-hidden", "追评内容");
  label.htmlFor = input.id;
  const button = makeText("button", "button button-primary comment-submit", "登录后追评");
  button.type = "submit";
  const feedback = makeText("p", "feedback comment-submit-status", "");
  feedback.setAttribute("role", "status");
  form.append(label, input, button, feedback);
  if (canPost) section.append(form);

  const known = new Map();
  let fromSnapshot = false;
  let page = 1;
  let visible = 0;
  let hasMore = issue.comments !== 0;
  let loading = false;
  let loaded = false;
  function renderList() {
    if (!loaded || loading) return;
    const comments = [...known.values()].slice(0, visible);
    for (const comment of recentComments.get(number)?.values() ?? []) {
      if (!known.has(comment.id)) comments.push(comment);
    }
    const entries = document.createDocumentFragment();
    for (const comment of comments) entries.append(renderComment(number, comment));
    list.replaceChildren(entries);
    setFeedback(listStatus, comments.length ? "" : hasMore ? "这一页没有可显示的追评。" : "暂无追评。");
    more.hidden = !hasMore;
  }

  async function loadMore() {
    if (loading) return;
    if (fromSnapshot) {
      visible += commentPageSize;
      hasMore = visible < known.size;
      loaded = true;
      renderList();
      return;
    }
    if (!hasMore) {
      loaded = true;
      renderList();
      return;
    }

    loading = true;
    more.disabled = true;
    setFeedback(listStatus, "正在加载追评…");
    try {
      const { data, link } = await requestIssues(`${target.issues}/${number}/comments?per_page=${commentPageSize}&page=${page}`);
      if (!Array.isArray(data)) throw new Error("GitHub 返回了无法读取的追评数据。");
      for (const comment of data) {
        if (isVisibleComment(comment)) known.set(comment.id, comment);
      }
      visible = known.size;
      hasMore = /;\s*rel="next"/.test(link);
      page++;
      loaded = true;
    } catch (error) {
      setFeedback(listStatus, `追评加载失败。${error.message}`, true);
      more.hidden = false;
      return;
    } finally {
      loading = false;
      more.disabled = false;
    }
    renderList();
    if (document.activeElement === input) input.scrollIntoView({ block: "nearest" });
  }

  function load(comments) {
    if (loaded || loading) return;
    fromSnapshot = Array.isArray(comments);
    if (fromSnapshot) {
      // The index has no comment IDs. Reconcile local replies only once we see them.
      const recent = recentComments.get(number);
      for (const comment of comments) {
        if (isVisibleComment(comment)) known.set(comment.id, comment);
        recent?.delete(comment?.id);
      }
      if (recent && !recent.size) recentComments.delete(number);
    }
    loadMore();
  }

  const view = { number, card, section, input, button, feedback, renderList, load };
  more.addEventListener("click", loadMore);
  form.addEventListener("submit", (event) => submitComment(event, view));
  input.addEventListener("input", () => {
    input.setCustomValidity("");
    if (input.value) commentDrafts.set(number, input.value);
    else commentDrafts.delete(number);
  });
  updateCommentControls(view);
  commentViews.set(number, view);
  return view;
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
  const title = feedbackBoard && issue.title.startsWith(feedbackTitlePrefix)
    ? issue.title.slice(feedbackTitlePrefix.length) || issue.title : issue.title;
  const byline = makeText("span", "issue-meta", metadata);
  main.append(makeText("span", "issue-title", title), byline);
  const likes = !feedbackBoard && !authTestRegion ? makeText("span", "issue-likes", "") : null;
  const initialLikes = likes ? window.IssueFiles.likeCount(issue) : 0;
  const showLikes = count => { likes.textContent = `${count} 个赞`; };
  if (likes) {
    showLikes(window.PostLikes.count(issue.number, initialLikes));
    byline.append(likes);
  }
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
  if (post.setup) {
    const setup = makeText("div", "issue-setup", "");
    for (const { key, label } of setupFields) {
      if (post.setup[key]) setup.append(makeText("span", "", `${label} · ${post.setup[key]}`));
    }
    if (setup.childElementCount) detail.append(setup);
  }
  const content = document.createElement("div");
  content.className = "issue-body markdown-body";
  const view = createCommentView(issue, card);
  let full = isIssueSummary(issue) ? null : issue;
  let loading = false;
  view.section.hidden = true;
  const actions = document.createElement("div");
  actions.className = "issue-actions";
  const likeControl = likes && canPost ? document.createElement("span") : null;
  if (likeControl) {
    likeControl.className = "post-like-control";
    actions.append(likeControl);
  }
  actions.append(makeLink("issue-link", "在 GitHub 查看", issueUrl(issue.number)));
  detail.append(content, actions, view.section);
  card.append(summary, detail);

  function showLikeControl() {
    if (!likeControl || view.removeLike) return;
    view.removeLike = window.PostLikes.mount(likeControl, {
      issueNumber: issue.number, count: initialLikes,
      getSession: () => activeSession(githubSession) ? githubSession.session : "",
      login: () => {
        if (githubSession) clearGitHubSession();
        const url = new URL(location.href);
        startGitHubLogin(undefined, false, {
          number: issue.number,
          portal: url.searchParams.get("like") === String(issue.number) && url.searchParams.get("from") === "portal",
        });
      },
      onChange: showLikes,
    });
  }

  view.focusLike = async message => {
    card.open = true;
    showLikeControl();
    if (!likeControl || !await window.PostLikes.ready()) return summary.focus();
    if (!card.open || !card.isConnected) return;
    likeControl.querySelector(".post-like-button")?.focus();
    const status = likeControl.querySelector(".post-like-status");
    if (message && status) setFeedback(status, message, true);
  };

  async function expand() {
    if (!card.isConnected) return;
    if (!card.open) {
      view.removeLike?.();
      view.removeLike = undefined;
      return;
    }
    showLikeControl();
    if (loading) return;
    if (!full) {
      loading = true;
      content.textContent = "正在加载正文和追评…";
      try {
        full = await window.IssueFiles.readDetail(target.slug, issue);
      } catch {
        const retry = makeText("button", "button", "重新加载");
        retry.type = "button";
        retry.addEventListener("click", () => {
          if (view.focusReply) summary.focus();
          expand();
        });
        content.replaceChildren("正文和追评加载失败，请重试。 ", retry);
        return;
      } finally {
        loading = false;
      }
      content.replaceChildren();
      if (!card.open || !card.isConnected) return;
    }
    if (!content.hasChildNodes()) {
      const body = readIssueMetadata(full).body;
      if (!body.trim()) content.textContent = feedbackBoard ? "这条留言没有正文。" : "这篇帖子没有正文。";
      else postTags.renderMarkdown(content, body);
    }
    view.section.hidden = false;
    view.load(full.comments);
    if (view.focusReply && document.activeElement === summary) view.input.focus();
    view.focusReply = false;
  }
  card.addEventListener("toggle", expand);
  return card;
}

async function readPublicSnapshot(signal, refresh) {
  if (!refresh && publicSnapshot) return publicSnapshot;

  try {
    const snapshot = await window.IssueFiles.readIndex(target.slug, { signal, refresh });
    const syncedAt = new Date(snapshot.synced_at);
    if (signal.aborted || (publicSnapshot && syncedAt < publicSnapshot.syncedAt)) return publicSnapshot;

    if (recentIssues.size) {
      const knownIssues = new Set(snapshot.issues.map((issue) => issue.number));
      for (const [number, issue] of recentIssues) {
        if (knownIssues.has(number) || Date.parse(issue.created_at) <= syncedAt.getTime()) recentIssues.delete(number);
      }
    }
    const issues = snapshot.issues.filter(isBoardIssue);
    if (recentComments.size) {
      const listed = new Set(issues.map((issue) => issue.number));
      for (const number of recentComments.keys()) {
        if (!listed.has(number) && !recentIssues.has(number)) recentComments.delete(number);
      }
    }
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
  const issues = data.filter(isBoardIssue);
  recentIssues.clear();
  collectTags(issues, discoveredTags);
  const tagKey = currentTagKey(discoveredTags);
  const filtered = issues.filter((issue) => matchesTag(issue, tagKey));
  return { data: filtered, hasMore: /;\s*rel="next"/.test(link) };
}

async function loadIssues(reset = true, refresh = false) {
  if (!target) return;
  if (refresh && !publicSnapshot) {
    discoveredTags.clear();
    if (!presetKeys.has(postTags.tagKey(activeTag))) activeTag = "";
  }
  if (reset) {
    listRequest?.abort();
    renderedIssues.clear();
    for (const view of commentViews.values()) view.removeLike?.();
    commentViews.clear();
    elements["issue-list"].replaceChildren();
    nextPage = 1;
  } else if (listRequest || !nextPage) {
    return;
  }

  const controller = new AbortController();
  listRequest = controller;
  elements["issue-list"].setAttribute("aria-busy", "true");
  elements["load-more"].hidden = true;
  setStatus("list-status", `正在加载${entryName}…`);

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
    const emptyMessage = nextPage ? `当前页没有匹配的${entryName}，可以继续加载。`
      : feedbackBoard ? "暂无留言，欢迎分享你希望平台改进的地方。" : "当前筛选下没有帖子。";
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
    const query = feedbackBoard ? "?" + new URLSearchParams({ q: 'is:issue is:open in:title "[平台反馈]"' }) : "";
    status.append(makeLink("issue-link", feedbackBoard ? "在 GitHub 查看站内留言" : "在 GitHub 查看 Issues", `${target.web}/issues${query}`));
    elements["load-more"].hidden = reset;
  } finally {
    if (listRequest === controller) {
      listRequest = undefined;
      elements["issue-list"].removeAttribute("aria-busy");
    }
  }
}

function readAuthStorage(key, prefix = authStorage) {
  try {
    return JSON.parse(sessionStorage.getItem(`${prefix}:${key}`));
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
  elements["submit-issue"].disabled = !canPost || posting || authBusy;
  elements["compose-help"].textContent = help;
  elements["compose-help"].hidden = !help;
  for (const view of commentViews.values()) updateCommentControls(view);
}

function clearGitHubSession() {
  githubSession = undefined;
  clearAuthStorage("session");
  updateAuthControls();
  window.PostLikes.sessionChanged();
}

function base64Url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function readSetup() {
  return Object.fromEntries(Array.from(setupInputs, ([key, input]) => [key, input.value.trim()]).filter(([, value]) => value));
}

function setupDefaults() {
  try {
    return JSON.parse(localStorage.getItem(setupStorage)) ?? {};
  } catch {
    return {};
  }
}

function showSetupStatus() {
  const skipped = elements["omit-setup"].checked;
  const count = Object.keys(readSetup()).length;
  elements["setup-inputs"].hidden = skipped;
  elements["setup-status"].textContent = skipped ? "本帖不附带" : count ? `将公开 ${count} 项` : "选填";
}

function restoreSetup(draft) {
  const saved = setupDefaults();
  versions = new Map(Object.entries(saved.versions ?? {}));
  setupGame = elements["related-game"].value.trim().normalize();
  const source = draft ? draft.setup : { ...saved.common, gameVersion: versions.get(setupGame) };
  for (const [key, input] of setupInputs) {
    const value = source?.[key];
    input.value = typeof value === "string" ? value.slice(0, input.maxLength) : "";
  }
  elements["omit-setup"].checked = Boolean(draft?.omitSetup);
  elements["setup-field"].open = Boolean(draft?.setupOpen);
  showSetupStatus();
}

function rememberSetup() {
  if (elements["omit-setup"].checked) return;
  const { gameVersion, ...common } = readSetup();
  const saved = new Map(Object.entries(setupDefaults().versions ?? {}));
  if (setupGame) {
    if (gameVersion) saved.set(setupGame, gameVersion);
    else saved.delete(setupGame);
  }
  try {
    localStorage.setItem(setupStorage, JSON.stringify({ common, versions: Object.fromEntries(saved) }));
  } catch {
    // Browser storage is optional and the Issue has already been published.
  }
}

function initializeSetup() {
  for (const { key, label, hint, options } of setupFields) {
    const field = makeText("label", "", label);
    const input = document.createElement("input");
    Object.assign(input, { name: key, className: "control", maxLength: 64, placeholder: hint, autocomplete: "off" });
    field.append(input);
    if (options) {
      const list = document.createElement("datalist");
      list.id = "choices-" + key;
      for (const value of options) list.append(new Option(value, value));
      input.setAttribute("list", list.id);
      field.append(list);
    }
    elements["setup-inputs"].append(field);
    setupInputs.set(key, input);
  }
  elements["setup-field"].addEventListener("input", showSetupStatus);
  elements["related-game"].addEventListener("input", () => {
    const game = elements["related-game"].value.trim().normalize();
    if (game === setupGame) return;
    const version = setupInputs.get("gameVersion");
    versions.set(setupGame, version.value);
    setupGame = game;
    const value = versions.get(game);
    version.value = typeof value === "string" ? value.slice(0, version.maxLength) : "";
    showSetupStatus();
  });
}

function captureDraft() {
  const text = {
    title: elements["issue-title"].value,
    body: elements["issue-body"].value,
  };
  if (feedbackBoard) return text;
  return {
    ...text,
    styleCode: elements["style-code"].value,
    setup: readSetup(),
    omitSetup: elements["omit-setup"].checked,
    setupOpen: elements["setup-field"].open,
    selectedTags: presetInputs.filter((input) => input.checked).map((input) => input.value),
    game: elements["related-game"].value,
    customTags: elements["custom-tags"].value,
  };
}

function restoreDraft(draft) {
  elements["issue-title"].value = draft?.title ?? "";
  elements["issue-body"].value = draft?.body ?? "";
  if (feedbackBoard) return;
  elements["style-code"].value = draft?.styleCode ?? "";
  elements["style-code-field"].open = Boolean(draft?.styleCode);
  elements["related-game"].value = draft?.game ?? "";
  restoreSetup(draft);
  elements["custom-tags"].value = draft?.customTags ?? "";
  const selected = Array.isArray(draft?.selectedTags) ? draft.selectedTags : [];
  for (const input of presetInputs) input.checked = selected.includes(input.value);
}

async function startGitHubLogin(commentNumber, composing = false, like) {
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
      throw new Error(authMessage("oauth_start_response"));
    }
    const state = data?.state;
    const urlStates = authorizeUrl.searchParams.getAll("state");
    if (authorizeUrl.origin !== "https://github.com" || authorizeUrl.pathname !== "/login/oauth/authorize"
        || authorizeUrl.username || authorizeUrl.password || authorizeUrl.hash
        || typeof state !== "string" || !state.trim() || urlStates.length !== 1 || urlStates[0] !== state) {
      throw new Error(authMessage("oauth_start_response"));
    }
    const draft = authTestRegion ? undefined : captureDraft();
    const comment = commentNumber ? { number: commentNumber, body: commentDrafts.get(commentNumber) ?? "" } : undefined;
    const board = feedbackBoard ? "feedback" : undefined;
    const compose = !comment && !like && (composing || location.hash === "#compose");
    try {
      sessionStorage.setItem(`${authStorage}:pending`, JSON.stringify({ base: authBase, state, verifier, draft, comment, board, compose, like }));
    } catch {
      throw new Error("无法保存登录状态。请允许此站点使用会话存储后重试。");
    }
    location.assign(authorizeUrl.href);
  } catch (error) {
    clearAuthStorage("pending");
    authBusy = false;
    updateAuthControls();
    const view = commentViews.get(commentNumber);
    if (view) setFeedback(view.feedback, error.message, true);
    else if (like) commentViews.get(like.number)?.focusLike(error.message);
    else setLoginFeedback(error.message, true);
  }
}

async function requestAuth(path, body, session) {
  const headers = { "Content-Type": "application/json" };
  if (session) headers.Authorization = `Bearer ${session}`;
  const comment = path.startsWith("/issues/");
  const login = path.startsWith("/auth/");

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
    if (comment) throw new Error("暂时无法确认追评是否发布。请先查看原帖的讨论串，再重试。");
    throw new Error(path === "/issues" ? "暂时无法确认提交结果。请先到 GitHub 查看是否已创建，再重试。" : "无法连接 GitHub 登录服务。请稍后重试。");
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const expiredSession = response.status === 401 && session;
    if (expiredSession) clearGitHubSession();
    const error = expiredSession ? "auth_required" : data?.error;
    const reference = data?.reference;
    const detail = typeof reference === "string" && /^[A-Za-z0-9-]{8,36}$/.test(reference) ? `（故障编号 ${reference}）` : "";
    if (login && (!error || error === "not_found" || error === "login_failed" || error === "upstream_error")) {
      throw new Error(`GitHub ${path === "/auth/start" ? "登录启动" : "授权回调"}失败（HTTP ${response.status}）。请重新发起登录。${detail}`);
    }
    throw new Error(authMessage(error, comment) + detail);
  }
  return data;
}

function authMessage(code, comment = false) {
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

function openPortalTarget(url) {
  if (url.hash === "#compose" && !feedbackBoard) {
    const input = elements["related-game"];
    const game = url.searchParams.get("game") ?? "";
    if (!input.value && game.length <= input.maxLength && !/[\p{Cc}\p{Zl}\p{Zp}]/u.test(game)) {
      input.value = game.trim();
    }
    return;
  }
  const reply = /^#reply-([1-9]\d*)$/.exec(url.hash);
  if (reply && Number.isSafeInteger(Number(reply[1]))) returningComment = { number: Number(reply[1]) };
  const like = url.searchParams.get("like");
  if (!feedbackBoard && /^[1-9]\d*$/.test(like) && Number.isSafeInteger(Number(like))) {
    returningLike = { number: Number(like) };
  }
}

function setLoginFeedback(message, isError = false) {
  if (returningComment) {
    returningComment.message = message;
    returningComment.isError = isError;
  } else if (returningLike) {
    if (isError) returningLike.message = message;
  } else {
    setStatus(authTestRegion ? "auth-test-status" : "submit-status", message, isError);
  }
}

async function initializeAuth() {
  const callbackUrl = new URL(location.href);
  const { searchParams } = callbackUrl;
  const returned = searchParams.has("code") || (searchParams.has("state") && searchParams.has("error"));
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const providerError = searchParams.get("error");
  const pending = returned && authBase && target ? readAuthStorage("pending") : null;
  if (returned) {
    for (const key of ["code", "state", "error", "error_description", "error_uri", "iss"]) searchParams.delete(key);
    if (authTestRegion) searchParams.set("auth-region", authTestRegion);
    if (feedbackBoard) {
      searchParams.set("board", "feedback");
      if (pending?.state === state && pending?.compose) callbackUrl.hash = "#compose";
    } else if (searchParams.get("board") === "feedback") {
      searchParams.delete("board");
    }
    if (!feedbackBoard && !authTestRegion && pending?.state === state &&
        Number.isSafeInteger(pending?.like?.number) && pending.like.number > 0) {
      returningLike = { number: pending.like.number, portal: pending.like.portal === true };
      searchParams.set("like", returningLike.number);
      if (returningLike.portal) searchParams.set("from", "portal");
    }
    history.replaceState(null, "", callbackUrl.href);
  }
  if (!authBase || !target) return;

  const saved = readAuthStorage("session");
  if (activeSession(saved)) githubSession = saved;
  else clearAuthStorage("session");
  updateAuthControls();
  if (!returned) {
    if (canPost) {
      openPortalTarget(callbackUrl);
      if (!feedbackBoard) restoreSetup();
    }
    return;
  }

  clearAuthStorage("pending");
  if (!state || pending?.state !== state || typeof pending.verifier !== "string") {
    setLoginFeedback("请在发起 GitHub 登录的标签页完成授权。", true);
    return;
  }
  if (!authTestRegion) restoreDraft(pending.draft);
  const comment = pending.comment;
  if (!authTestRegion && Number.isSafeInteger(comment?.number) && comment.number > 0
      && typeof comment.body === "string" && comment.body.length <= maxCommentLength) {
    commentDrafts.set(comment.number, comment.body);
    returningComment = { number: comment.number };
  }
  if (pending.base !== authBase) {
    setLoginFeedback("登录服务地址已更新。请重新发起 GitHub 登录。", true);
    return;
  }
  if (providerError || !code) {
    setLoginFeedback(providerError === "access_denied" ? authMessage(providerError) : "GitHub 未返回有效的授权码。请重新发起登录。", true);
    return;
  }

  authBusy = true;
  setPosting(true);
  setLoginFeedback("正在完成 GitHub 登录…");
  const callbackStarted = performance.now();
  const callbackElapsed = () => ` 授权回调耗时 ${((performance.now() - callbackStarted) / 1000).toFixed(2)} 秒。`;
  try {
    const data = await requestAuth("/auth/session", { code, state, verifier: pending.verifier });
    const entry = { base: authBase, session: data?.session, login: data?.login, expires_at: data?.expires_at };
    if (!activeSession(entry)) throw new Error(authMessage("oauth_session_invalid"));
    githubSession = entry;
    let savedSession = false;
    try {
      sessionStorage.setItem(`${authStorage}:session`, JSON.stringify(entry));
      savedSession = true;
    } catch {
      // The current page can still use the in-memory session.
    }
    if (returningLike?.portal && savedSession) {
      const { number } = returningLike;
      returningLike = undefined;
      location.replace(`./#/topic/${number}`);
      return;
    }
    if (authTestRegion) setLoginFeedback(`GitHub 授权成功。${callbackElapsed()}`);
    else setLoginFeedback(returningComment ? "已登录 GitHub。检查内容后点击发布追评。" : "已登录 GitHub。检查内容后即可提交。");
  } catch (error) {
    setLoginFeedback(authTestRegion ? error.message + callbackElapsed() : error.message, true);
  } finally {
    authBusy = false;
    setPosting(false);
    window.PostLikes.sessionChanged();
    if (!returningComment && !returningLike && elements["issue-title"].value) elements["submit-issue"].focus();
  }
}

async function issueView(number) {
  if (!commentViews.has(number)) {
    const issue = recentIssues.get(number) ?? (publicSnapshot
      ? publicSnapshot.issues.find((entry) => entry.number === number)
      : (await requestIssues(`${target.issues}/${number}`)).data);
    if (!commentViews.has(number) && issue?.number === number && isBoardIssue(issue)) {
      elements["issue-list"].prepend(renderIssue(issue));
      renderedIssues.add(number);
    }
  }
  const view = commentViews.get(number);
  if (!view) throw new Error("原帖已关闭或暂不可访问。");
  return view;
}

async function restoreCommentPost() {
  const { number, message, isError } = returningComment;
  returningComment = undefined;
  try {
    const view = await issueView(number);
    view.input.value = commentDrafts.get(number) ?? "";
    setFeedback(view.feedback, message, isError);
    view.card.open = true;
    if (view.section.hidden) {
      view.focusReply = true;
      view.card.querySelector("summary").focus();
    } else view.input.focus();
  } catch (error) {
    setStatus("submit-status", error.message, true);
  }
}

async function restoreLikePost() {
  const { number, message } = returningLike;
  returningLike = undefined;
  try {
    const view = await issueView(number);
    await view.focusLike(message);
  } catch (error) {
    setStatus("list-status", error.message, true);
  }
}

async function submitComment(event, view) {
  event.preventDefault();
  const { number, input } = view;
  if (!canPost || authBusy || sendingComments.has(number)) return;
  const body = input.value;
  input.setCustomValidity(body.trim() ? "" : "请输入追评内容。");
  if (!input.reportValidity()) return;
  setFeedback(view.feedback, "");
  commentDrafts.set(number, body);
  if (githubSession && !activeSession(githubSession)) clearGitHubSession();
  if (!githubSession) {
    startGitHubLogin(number);
    return;
  }

  sendingComments.add(number);
  updateCommentControls(view);
  setFeedback(view.feedback, "正在发布追评…");
  try {
    const comment = await requestAuth(`/issues/${number}/comments`, { body }, githubSession.session);
    if (!isVisibleComment(comment)) throw new Error(authMessage("upstream_error", true));
    if (!recentComments.has(number)) recentComments.set(number, new Map());
    recentComments.get(number).set(comment.id, comment);
    commentDrafts.delete(number);
    const current = commentViews.get(number) ?? view;
    current.input.value = "";
    current.renderList();
    const status = setFeedback(current.feedback, "已发布追评。 ");
    status.append(makeLink("issue-link", "在 GitHub 查看", `${issueUrl(number)}#issuecomment-${comment.id}`));
  } catch (error) {
    setFeedback((commentViews.get(number) ?? view).feedback, error.message, true);
  } finally {
    sendingComments.delete(number);
    updateAuthControls();
  }
}

function readDraft() {
  const title = elements["issue-title"];
  const content = elements["issue-body"];
  const name = title.value.trim();
  const subject = feedbackBoard ? name.replace(/^(?:\[平台反馈\](?:\s+|$))+/u, "") : name;
  title.setCustomValidity(subject ? "" : `请输入${entryName}标题。`);
  if (feedbackBoard) {
    const body = postTags.formatFeedbackBody(content.value);
    content.setCustomValidity(!postTags.stripFeedbackMarker(body).trim() ? "请输入留言内容。"
      : body.length > content.maxLength ? "留言内容过长，请缩短后再提交。" : "");
    if (!elements["compose-form"].reportValidity()) return null;
    return { title: feedbackTitlePrefix + subject, body };
  }
  if (!elements["compose-form"].reportValidity()) return null;
  const draft = captureDraft();
  let body;
  try {
    body = postTags.formatIssueBody(draft.body, draft.selectedTags, draft.customTags, draft.game, draft.omitSetup ? null : draft.setup);
    if (draft.styleCode.trim()) {
      // Keep the Markdown metadata at the very start, even for a post with no description.
      const { body: content } = postTags.parseFrontMatter(body);
      const header = body.slice(0, body.length - content.length);
      const separator = header && !header.endsWith("\n") ? "\n\n" : "";
      body = header + separator + postTags.formatStyleCode(content, draft.styleCode);
    }
  } catch (error) {
    setStatus("tag-error", error.message, true);
    return null;
  }
  if (postTags.isFeedback({ body })) {
    setStatus("submit-status", "平台反馈请通过留言板提交。", true);
    return null;
  }
  setStatus("tag-error", "");
  if (body.length > elements["issue-body"].maxLength) {
    setStatus("submit-status", "正文、风格码和标签合计过长，请缩短后再提交。", true);
    elements["issue-body"].focus();
    return null;
  }
  return { title: draft.title.trim(), body };
}

function setPosting(value) {
  posting = value;
  for (const id of ["issue-title", "issue-body", "related-game", "custom-tags", "style-code"]) elements[id].disabled = value;
  for (const input of [...presetInputs, ...setupInputs.values(), elements["omit-setup"]]) input.disabled = value;
  updateAuthControls();
}

async function submitIssue(event) {
  event.preventDefault();
  if (!canPost || posting || authBusy) return;
  setStatus("submit-status", "");
  const draft = readDraft();
  if (!draft) return;
  if (githubSession && !activeSession(githubSession)) clearGitHubSession();
  if (!githubSession) {
    startGitHubLogin(undefined, true);
    return;
  }

  setPosting(true);
  setStatus("submit-status", "正在提交…");
  try {
    const data = await requestAuth("/issues", draft, githubSession.session);
    if (!Number.isSafeInteger(data?.number) || data.number < 1) throw new Error(authMessage("upstream_error"));
    if (isBoardIssue(data)) recentIssues.set(data.number, { ...data, comments: [] });
    if (!feedbackBoard) rememberSetup();
    elements["compose-form"].reset();
    if (!feedbackBoard) {
      restoreSetup();
      elements["style-code-field"].open = false;
    }
    const status = setStatus("submit-status", feedbackBoard ? "留言已提交。 " : "已创建 ");
    status.append(makeLink("issue-link", `Issue #${data.number}`, issueUrl(data.number)));
    if (!matchesTag(data)) activeTag = "";
    loadIssues();
  } catch (error) {
    setStatus("submit-status", error.message, true);
  } finally {
    setPosting(false);
  }
}

function initializeFeedbackBoard() {
  document.title = "留言板 · 画质折腾局";
  elements["community-heading"].textContent = "留言板";
  document.querySelector(".hero-intro").textContent = "建议新功能，或反馈使用本站时遇到的问题。你的留言会供后续研发参考。";
  elements["issues-heading"].textContent = "用户留言";
  elements["compose-heading"].textContent = "提交留言";
  elements["compose-shortcut"].firstChild.textContent = "写留言";
  elements["issue-title"].maxLength = 256 - feedbackTitlePrefix.length;
  elements["issue-title"].placeholder = "用一句话概括建议或问题";
  elements["issue-body"].required = true;
  elements["issue-body"].placeholder = "例如希望增加什么功能、遇到问题时做了什么，以及希望怎样改进";
  elements["issue-body"].labels[0].textContent = "留言内容";
  elements["issue-body"].setAttribute("aria-describedby", "public-feedback attachment-help");
  elements["public-feedback"].hidden = false;
  elements["tag-filters"].hidden = true;
  elements["submit-issue"].textContent = "提交留言";
  for (const field of document.querySelectorAll("[data-discussion-only]")) field.hidden = true;
}

elements["github-login"].addEventListener("click", () => startGitHubLogin());
elements["github-logout"].addEventListener("click", () => {
  clearGitHubSession();
  if (authTestRegion) setLoginFeedback("已退出本次 GitHub 登录测试。");
  else setStatus("submit-status", "已退出本站的 GitHub 登录。");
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
elements["issue-body"].addEventListener("input", () => elements["issue-body"].setCustomValidity(""));
for (const id of ["preset-tags", "related-game", "custom-tags", "issue-body", "setup-field"]) {
  elements[id].addEventListener("input", () => setStatus("tag-error", ""));
}
elements["compose-form"].addEventListener("submit", submitIssue);

const activeSection = feedbackBoard ? "feedback" : "forum";
for (const { key, href, label, shortLabel } of window.NRNavigation.sections) {
  const link = document.createElement("a");
  link.href = href;
  link.append(makeText("span", "site-nav-label", label), makeText("span", "site-nav-short", shortLabel));
  if (key === activeSection) link.setAttribute("aria-current", "page");
  elements["site-nav"].append(link);
}

if (authTestRegion) {
  elements.compose.hidden = true;
  elements["compose-shortcut"].hidden = true;
  elements["auth-test"].hidden = false;
  elements["auth-test-region"].textContent = authBase
    ? `${authTestService.label}节点。点击 GitHub 登录，验证授权。`
    : `${authTestService.label}测试节点暂不可用。`;
}
if (feedbackBoard) initializeFeedbackBoard();
else {
  initializeTagControls();
  initializeSetup();
}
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

Promise.all([initializeAuth(), target ? loadIssues() : undefined]).then(() => {
  if (returningComment) return restoreCommentPost();
  if (returningLike) return restoreLikePost();
  // On mobile, loading the list moves the form below the initial anchor position.
  if (canPost && location.hash === "#compose" && document.activeElement === document.body) {
    elements.compose.scrollIntoView();
  }
});
