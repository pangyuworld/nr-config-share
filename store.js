"use strict";

// The fixtures are immutable. Persist only local changes and the time of first visit.
window.NRStore = (() => {
  const data = window.NRData;
  const key = "nr.local.v1";
  const viewer = "本地玩家";
  const loaded = Date.now();
  const empty = () => ({ since: loaded, topics: [], comments: {}, logged: false, compact: false });
  let durable = true;

  function read() {
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (saved && Number.isFinite(saved.since) && Array.isArray(saved.topics) && saved.comments) return saved;
    } catch {
      durable = false;
    }
    return empty();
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
  commit(local);
  function update(changes) {
    // Merge against the newest local snapshot before writing from another tab.
    const previous = durable ? read() : local;
    return commit({ ...previous, ...changes(previous) });
  }
  window.addEventListener("storage", event => {
    if (event.key === key && durable) local = read();
  });

  function relativeTime(entries) {
    return entries.map(item => ({ ...item, time: item.time + (local.since - loaded) }));
  }
  function topics() {
    return [...local.topics, ...relativeTime(data.topics)].sort((a, b) => b.time - a.time);
  }
  function thread(path) {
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
    if (!local.logged || !find(path)) return false;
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
    viewer, topics, thread, find, saveTopic, comment, gameRecord, recordGame,
    get durable() { return durable; },
    get logged() { return local.logged; },
    get postSetup() { return local.postSetup; },
    get compact() { return local.compact; },
    setLogin: logged => update(() => ({ logged })),
    setCompact: compact => update(() => ({ compact })),
  };
})();
