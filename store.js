"use strict";

window.NRStore = (() => {
  const data = window.NRData;
  const preview = data.preview === true;
  const previewKey = "nr.local.v1";
  const key = preview ? previewKey : "nr.preferences.v1";
  const viewer = preview ? "本地玩家" : "";
  const loaded = Date.now();
  const empty = () => ({ since: loaded, topics: [], comments: {}, logged: false, compact: false });
  let durable = true;

  function read() {
    try {
      if (!preview) {
        // Migrate only the layout and library flags from the previous public preview.
        const preferences = JSON.parse(localStorage.getItem(key) ?? localStorage.getItem(previewKey));
        return { compact: preferences?.compact === true, library: preferences?.library };
      }
      const saved = JSON.parse(localStorage.getItem(key));
      if (saved && Number.isFinite(saved.since) && Array.isArray(saved.topics) && saved.comments) return saved;
    } catch {
      durable = false;
    }
    return preview ? empty() : { compact: false };
  }

  let local = read();
  function commit(next) {
    if (durable) {
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch (error) {
        if (error.name === "QuotaExceededError") return false;
        durable = false;
      }
    }
    local = next;
    return true;
  }
  if (preview) commit(local);
  function update(changes) {
    // Merge against the newest local snapshot before writing from another tab.
    const previous = durable ? read() : local;
    return commit({ ...previous, ...changes(previous) });
  }
  window.addEventListener("storage", event => {
    if (event.key === key && durable) local = read();
  });

  const repository = "pangyuworld/nr-config-share";
  let issueStatus = preview ? "ready" : "loading";
  let publicTopics = [];
  let publicComments = new Map();

  const gameKey = name => name.normalize("NFKC").toLowerCase().replace(/[\s:·\-《》]/gu, "");
  function gameId(name) {
    const key = gameKey(name);
    if (!key) return "";
    const exact = data.games.find(game => gameKey(game.name) === key || gameKey(game.id) === key);
    if (exact) return exact.id;
    const matches = data.games.filter(game => game.aliases.some(alias => gameKey(alias) === key));
    return matches.length === 1 ? matches[0].id : "";
  }

  function attribution(entry) {
    const time = Date.parse(entry.created_at);
    if (!Number.isFinite(time)) throw new Error("Invalid timestamp");
    const login = entry.user?.login;
    return { time, author: typeof login === "string" && login ? login : "账号不可用" };
  }

  function parseIssue(issue, threads) {
    if (!Number.isSafeInteger(issue.number) || issue.number < 1 || typeof issue.title !== "string" ||
        !Array.isArray(issue.comments)) throw new Error("Invalid issue");
    const id = String(issue.number);
    const parsed = window.PostTags.parseFrontMatter(issue.body);
    const labels = (issue.labels || []).map(label => typeof label === "string" ? label : label?.name);
    const tags = window.PostTags.uniqueTags([...parsed.tags, ...labels]);
    const comments = issue.comments.filter(c => !c.minimized && Number.isSafeInteger(c.id) && c.id > 0)
      .map(c => ({ id: String(c.id), ...attribution(c), body: typeof c.body === "string" ? c.body : "" }));
    threads.set("topic/" + id, comments);
    return {
      id, title: issue.title, ...attribution(issue), body: parsed.body, game: gameId(parsed.game), tags,
      setup: parsed.setup,
      category: tags.find(tag => data.categories.includes(tag)) || "综合交流",
      featured: labels.includes("精华"), solved: labels.includes("已解决"),
    };
  }

  async function loadIssues() {
    if (preview) return true;
    issueStatus = "loading";
    try {
      const url = `https://raw.githubusercontent.com/${repository}/refs/heads/issue-data/issues.json`;
      const response = await fetch(url, {
        credentials: "omit", redirect: "error", cache: "no-cache", signal: AbortSignal.timeout(12000),
      });
      if (!response.ok) throw new Error("Issue snapshot unavailable");
      const snapshot = await response.json();
      if (snapshot.repository?.toLowerCase() !== repository || !Array.isArray(snapshot.issues) ||
          !Number.isFinite(Date.parse(snapshot.synced_at))) throw new Error("Invalid issue snapshot");
      const threads = new Map();
      publicTopics = snapshot.issues.filter(issue => issue.state === "open" && !issue.pull_request)
        .map(issue => parseIssue(issue, threads)).sort((a, b) => b.time - a.time);
      publicComments = threads;
      issueStatus = "ready";
      return true;
    } catch {
      publicTopics = [];
      publicComments.clear();
      issueStatus = "error";
      return false;
    }
  }

  function relativeTime(entries) {
    return entries.map(item => ({ ...item, time: item.time + (local.since - loaded) }));
  }
  function topics() {
    if (!preview) return publicTopics;
    return [...local.topics, ...relativeTime(data.topics)].sort((a, b) => b.time - a.time);
  }
  function thread(path) {
    if (!preview) return publicComments.get(path) || [];
    return [...relativeTime(data.comments[path] || []), ...(local.comments[path] || [])];
  }
  function find(path) {
    const [type, id] = path.split("/");
    const list = { topic: topics(), config: data.configs, guide: data.guides, game: data.games }[type];
    return Array.isArray(list) ? list.find(item => item.id === id) : undefined;
  }

  // These flags are entered by the player. The site never scans installed software.
  function gameRecord(id) {
    const record = local.library?.[id];
    return {
      installed: ["yes","no"].includes(record?.installed) ? record.installed : "",
      source: data.gameSources.includes(record?.source) ? record.source : "",
    };
  }

  function recordGame(id, installed, source) {
    if (!data.games.some(g => g.id === id) || !["yes","no",""].includes(installed) ||
        (source && !data.gameSources.includes(source))) return false;
    return update(snapshot => {
      const library = { ...snapshot.library };
      if (installed || source) library[id] = { installed, source };
      else delete library[id];
      return { library };
    });
  }

  function nextPostSetup(previous, game, setup = {}) {
    const { gameVersion, ...common } = setup;
    const versions = { ...previous?.versions };
    if (gameVersion) versions[game] = gameVersion;
    else delete versions[game];
    return { common, versions };
  }

  function saveTopic(values, editId) {
    if (!preview) return false;
    let id;
    const saved = update(snapshot => {
      if (!snapshot.logged) return {};
      const existing = snapshot.topics.find(item => item.id === editId);
      if (editId && !existing) return {};
      id = existing?.id || String(Date.now());
      const { title, category, game, body, tags, setup } = values;
      const item = { title, category, game, body, tags, setup, id, mine: true, author: viewer,
        time: existing?.time || Date.now(), edited: Boolean(existing) };
      // Commit the new post and its defaults together. Edits keep their original scope.
      const changes = { topics: [item, ...snapshot.topics.filter(topic => topic.id !== id)] };
      if (!editId && !values.omitSetup) {
        changes.postSetup = nextPostSetup(snapshot.postSetup, game, setup);
      }
      return changes;
    });
    return saved && id;
  }

  function comment(path, body, reply) {
    if (!preview || !local.logged || !find(path)) return false;
    const entry = { id: String(Date.now()), time: Date.now(), author: viewer, body,
      parent: reply?.id, replyTo: reply?.author };
    let added = false;
    const saved = update(snapshot => {
      if (!snapshot.logged) return {};
      added = true;
      return { comments: { ...snapshot.comments, [path]: [...(snapshot.comments[path] || []), entry] } };
    });
    return saved && added;
  }

  return {
    viewer, topics, thread, find, saveTopic, comment, gameRecord, recordGame, loadIssues,
    get issueStatus() { return issueStatus; },
    get durable() { return durable; },
    get logged() { return preview && local.logged; },
    get postSetup() { return preview ? local.postSetup : undefined; },
    get compact() { return local.compact; },
    setLogin: logged => preview && update(() => ({ logged })),
    setCompact: compact => update(() => ({ compact })),
  };
})();
