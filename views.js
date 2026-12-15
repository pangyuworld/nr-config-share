"use strict";

window.NRViews = (() => {
  const { games, configs, guides, categories, links, setupFields,
    catalogueDate, performanceTiers, gameSources } = window.NRData;
  const store = window.NRStore;
  const localPreview = window.NRData.preview === true;
  const art = window.NRArt;
  const siteName = document.querySelector('meta[name="application-name"]').content;
  const wordmark = `<img src="./logo.svg?v=20261215-3" width="41" height="41" alt="">
    <span><strong>${siteName}</strong><small lang="en">Radeon &amp; OptiScaler Community</small></span>`;
  const labels = {
    home: "首页", guides: "软件教程", configs: "大神特调", forum: "社区讨论",
    games: "游戏库", links: "友情链接", more: "更多", search: "搜索",
    write: "发布帖子", edit: "编辑帖子", me: "个人中心",
  };
  const tabs = ["home", "guides", "configs", "forum", "games", "links"];
  const shortLabels = ["首页", "教程", labels.configs, "讨论", "游戏", "友链"];
  const parentSection = { topic: "forum", config: "configs", game: "games", guide: "guides", edit: "forum", write: "forum" };
  const paths={
   copy:'M8 8h13v13H8zM15 5V3H3v12h2',
   split:'M8 8l-4 4 4 4m8-8 4 4-4 4',
   full:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
   sliders:'M4 7h16M4 17h16M8 3v8m8 2v8',
   home:'m3 10 9-7 9 7v10q0 1-1 1h-5v-7H9v7H4q-1 0-1-1Z',
   games:'M8 5h8q4-1 5 6l1 6q-1 5-6-1H8q-5 6-6 1l1-6q1-7 5-6ZM6 10.8h4m-2-2v4m7.5-1h.1m2.3-2.3h.1',
   forum:'M21.5 11.5a9.5 8.6 0 0 1-9.5 8.6q-2 0-3.7-.7L3 21l1.5-4.8A9.5 8.6 0 1 1 21.5 11.5ZM8 10h8m-8 4h5',
   reply:'M21 11.5a9 8.5 0 0 1-9 8.5q-2 0-4-.8L3 21l1.4-5A9 8.5 0 1 1 21 11.5Z',
   more:'M3 4a1 1 0 0 1 1-1h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1ZM14 4a1 1 0 0 1 1-1h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1ZM3 15a1 1 0 0 1 1-1h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1ZM14 17.5h7m-3.5-3.5v7',
   guides:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
   configs:'m12 2 8 3v6q0 7-8 11-8-4-8-11V5Zm-4 9 3 3 5-5',
   links:'M10 13a5 5 0 0 0 7 .2l3.2-3.4a4.8 4.8 0 1 0-7-6.6l-1.7 1.7M14 11a5 5 0 0 0-7-.2l-3.2 3.4a4.8 4.8 0 0 0 7 6.6l1.7-1.7',
   find:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Zm-2 5.5 5 5',user:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 6 0 1 1 16 0',
   add:'M12 4v16M4 12h16',left:'m15 5-7 7 7 7',right:'m9 5 7 7-7 7',arrow:'M4 12h16m-7-7 7 7-7 7',
   write:'M4 20l1-5L17 3a2.8 2.8 0 0 1 4 4L9 19Zm10-14 4 4M13 20h8',pc:'M2 5a1 1 0 0 1 1-1h18a1 1 0 0 1 1 1v11H2ZM12 16v4m-5 0h10',
   code:'M9 6l-6 6 6 6m6-12 6 6-6 6',close:'m5 5 14 14M5 19 19 5',tick:'m4 12 5 5L20 6',external:'M5 19 19 5H7m12 0v12'
  };
  const icon=(k,n=21)=>'<svg aria-hidden="true" width="'+n+'" height="'+n+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>';

  // Dynamic text, including local drafts, never becomes application markup.
  function esc(value) {
    return String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
  }

  const md = text => {
    const node = document.createElement("div");
    window.PostTags.renderMarkdown(node, text || "");
    return `<div class="markdown-body">${node.innerHTML}</div>`;
  };
  function composeUrl(params) {
    const game = getGame(params.get("game"));
    return "./issues.html" + (game ? "?game="+encodeURIComponent(game.name) : "") + "#compose";
  }
  function go(path, text, css = "", attrs = "") {
    const [type,query] = path.split("?");
    const href = !localPreview && type === "write" ? composeUrl(new URLSearchParams(query)) : "#/"+path;
    return `<a href="${esc(href)}" class="${css}" ${attrs}>${text}</a>`;
  }
  const replyLink = (id,css) => `<a href="./issues.html#reply-${esc(id)}" class="${css}">${icon("write",16)}写评论</a>`;
  const action = (key, text, css = "", attrs = "") =>
    `<button type="button" data-action="${key}" class="${css}" ${attrs}>${text}</button>`;
  const current = active => active ? 'aria-current="page"' : "";
  const pressed = active => `aria-pressed="${Boolean(active)}"`;
  const badge = (value, tone = 0) => `<span class="badge tone-${tone}">${esc(value)}</span>`;
  const face = (value, tone = 0) => `<span class="avatar tone-${tone}" aria-hidden="true">${esc(Array.from(value)[0])}</span>`;
  const square = (key, tone) => `<span class="square tone-${tone}">${icon(key,22)}</span>`;
  const coverRevision = "a73a9acc5c1134b024e05013cc5931c6443e8cc5";
  const localCovers = ["127.0.0.1","localhost","[::1]"].includes(location.hostname);
  const coverRoot = `https://raw.githubusercontent.com/pangyuworld/nr-game-covers/${coverRevision}/covers/`;

  // Give the first visit a chance to cache images too. Never hold up the page
  // or download covers for pages the visitor hasn't opened.
  let waitForCache = false;
  async function enableCoverCache() {
    if (localCovers || !window.isSecureContext || location.protocol === "file:") return;
    const workers = navigator.serviceWorker;
    const script = new URL("./cover-worker.js?v="+coverRevision,location.href);
    if (!workers || workers.controller?.scriptURL === script.href) return;
    waitForCache = true;
    function releaseImages() {
      waitForCache = false;
      clearTimeout(timer);
      workers.removeEventListener("controllerchange",releaseImages);
      for (const image of document.querySelectorAll("img[data-cover-src]")) {
        image.src = image.dataset.coverSrc;
        image.removeAttribute("data-cover-src");
      }
    }
    const timer = setTimeout(releaseImages,1200);
    workers.addEventListener("controllerchange",releaseImages);
    try {
      await workers.register(script.href);
      if (workers.controller?.scriptURL === script.href) releaseImages();
    } catch {
      releaseImages();
    }
  }
  enableCoverCache();

  // All cover placements have an adjacent, accessible game title.
  function cover(game) {
    const style = game.coverLogo ? "cover-logo" : game.variant || "";
    const url = localCovers ? "assets/game-covers/"+game.cover+"?v="+coverRevision : coverRoot+game.cover;
    const image = game.cover ? `<img ${waitForCache ? "data-cover-src" : "src"}="${esc(url)}"
      crossorigin="anonymous" alt="" loading="lazy" decoding="async" data-cover="${esc(game.id)}">` : art.cover(game.art);
    return `<span class="cover ${style}">${image}</span>`;
  }
  const getGame = id => games.find(game => game.id === id);
  const tags = list => list.map(value => badge(value)).join("");
  const back = () => action("back", icon("left",16) + "返回", "back desktop");
  const head = (name, path = "", extra = "") => `<div class="section-head"><h2>${esc(name)}</h2>${path ?
    go(path, '查看全部' + icon("right",14), "sub-link", `aria-label="查看全部${esc(name)}"`) : extra}</div>`;
  const heading = (title, end = "") => `<div class="page-heading"><h1>${esc(title)}</h1>${end}</div>`;
  const blank = text => `<p class="empty">${esc(text)}</p>`;
  function discussionStatus() {
    if (store.issueStatus === "loading") return blank("正在加载讨论…");
    if (store.issueStatus === "error") return `<p class="empty">暂时无法加载讨论。
      <a class="text-btn" href="./issues.html">前往 GitHub 公开讨论${icon("right",16)}</a></p>`;
    return "";
  }

  function elapsed(stamp) {
    const minutes = Math.floor((Date.now() - stamp) / 60000);
    if (minutes < 1) return "刚刚";
    if (minutes < 60) return minutes + " 分钟前";
    if (minutes < 1440) return Math.floor(minutes / 60) + " 小时前";
    if (minutes < 10080) return Math.floor(minutes / 1440) + " 天前";
    return new Date(stamp).toLocaleDateString("zh-CN");
  }

  function header({ type, entry }) {
    const section = parentSection[type] || type;
    const detail = ["topic", "config", "guide", "game", "search", "me"].includes(type);
    const title = type === "game" && entry ? entry.name : labels[section] || "社区";
    const user = store.logged ? face(store.viewer) : icon("user",18) + '<span class="login-text">登录</span>';
    return `<div class="shell top ${detail ? 'secondary' : ''}">
      ${go("home", wordmark, "site-brand", `aria-label="${siteName} 首页"`)}
      <nav class="tabs" aria-label="主导航">${tabs.map((key, i) => go(key,
        `<span class="desktop">${labels[key]}</span><span class="mobile">${shortLabels[i]}</span>`, "", current(section === key))).join("")}</nav>
      <div class="top-actions">
        ${go("search",icon("find",20),type === "home" ? "desktop" : "",'aria-label="搜索"')}
        ${!localPreview ? (store.compact ? go("more",icon("more"),"mobile",'aria-label="更多与手机布局"') : "") :
          store.logged ? go("me", user, "account", 'aria-label="个人中心"') :
          action("login", user, store.compact ? "account desktop" : "account", 'aria-label="登录"') +
          (store.compact ? go("me", user, "account mobile", 'aria-label="个人中心与手机布局"') : "")}
        ${go("write", icon("add",18)+"发帖","btn primary quick-post")}
      </div>
    </div>${detail ? `<div class="mobile sub-header">${action("back",icon("left"),"",'aria-label="返回"')}
        <strong>${esc(title)}</strong>${go("home",icon("home"),"",'aria-label="返回首页"')}</div>` : ""}`;
  }

  function dock({type,entry}) {
    if (["edit","write","search","me"].includes(type)) return "";
    if (entry && type === "game") return `<div class="actions">${go("write?game="+entry.id, icon("write",17)+"在本游戏发帖","btn primary")}</div>`;
    if (type === "topic" && entry?.summary) return "";
    if (!localPreview && entry && type === "topic") return `<div class="actions">${replyLink(entry.id,"btn primary")}</div>`;
    if (entry && type === "config") return `<div class="actions">
      ${action("comment",icon("reply"),"mini",'aria-label="写评论"')}
      ${action("pc",icon("pc",17)+"电脑上用","btn soft")}
      ${action("code",icon("code",18)+"查看风格码","btn primary")}</div>`;
    if (entry && ["topic","guide"].includes(type)) return `<div class="actions">
      ${action("comment",icon("write",17)+"写评论…","reply-field")}
      ${action("comment","回复","mini text-btn")}</div>`;
    const active = ["guides","configs","links"].includes(type) ? "more" : type;
    return `<nav class="mobile-nav" aria-label="底部导航">
      ${["home","games","write","forum","more"].map(k => k === "write"
        ? go(k,`<span class="plus">${icon("add",26)}</span>`,"",'aria-label="发帖"')
        : go(k,icon(k,22) + (k === "forum" ? "讨论" : labels[k]),"",current(active === k))).join("")}
    </nav>`;
  }

  // Structured tags are derived from the post, separate from the author's free-form tags.
  function setupTags(setup) {
    if (!setup) return [];
    return setupFields.flatMap(({key, label}) => {
      const value = typeof setup[key] === "string" ? setup[key].trim() : "";
      return value ? [{key, label, value, tag: label + " · " + value}] : [];
    });
  }

  function setupCard(setup, preview = false) {
    const entries = setupTags(setup);
    if (!entries.length) return "";
    const items = entries.map(({ label, value, tag }) => {
      const text = `<span>${label}</span><strong>${esc(value)}</strong>`;
      return preview ? `<span class="setup-tag">${text}</span>` :
        go("forum?tag="+encodeURIComponent(tag), text, "setup-tag",
          `title="查找相同${label}的帖子" aria-label="筛选${esc(tag)}"`);
    });
    return `<section class="setup-card" aria-label="主机配置与软件版本">
      <div class="setup-title">${icon("pc",18)}运行环境
        ${preview ? "" : "<small>点击标签查找相同配置</small>"}</div>
      <div class="setup-tags">${items.join("")}</div></section>`;
  }

  function setupSummary(setup) {
    const entries = setupTags(setup);
    if (!entries.length) return "";
    const priority = ["gpu", "softwareVersion", "resolution"];
    const first = priority.map(key => entries.find(item => item.key === key)).filter(Boolean);
    const visible = [...first, ...entries.filter(item => !priority.includes(item.key))].slice(0, 3);
    const values = visible.map(({ key, label, value }) => {
      const prefix = key === "softwareVersion" ? "NR " : ["driver", "gameVersion"].includes(key) ? label + " " : "";
      return prefix + value;
    });
    return `<span class="setup-summary">${icon("pc",15)}<span>${esc(values.join(" · "))}</span></span>`;
  }

  function topicRows(list, { home = false, latest = false } = {}) {
    if (store.issueStatus !== "ready") return discussionStatus();
    if (!store.topics().length) return blank("暂无讨论");
    if (!list.length) return blank("没有匹配的主题，换个筛选条件试试。");
    return list.map((post,i) => {
      const comments = store.thread("topic/"+post.id);
      const game = getGame(post.game);
      const count = post.commentCount ?? comments.length;
      const last = latest && (post.lastReplyTime ?? comments.at(-1)?.time);
      const labels = [
        badge(post.category, [0,3,1,2,0][categories.indexOf(post.category)]),
        !home && post.featured ? badge("精华",3) : "",
        !home && post.solved ? badge("已解决",2) : "",
      ].join("");
      return go("topic/"+post.id, `${face(post.author,[0,2,1,3][i%4])}
        <span class="row-text"><strong class="topic-title">${esc(post.title)}</strong>
        <span class="meta">${labels}
        <span>${localPreview ? "" : "#"+post.id+" · "}${esc(post.author)}${game ? `<span class="desktop"> · ${esc(game.name)}</span>` : ""}
        · ${last ? "回复于 " : ""}${elapsed(last || post.time)}</span></span>
        ${home ? "" : setupSummary(post.setup)}</span>
        <span class="count" aria-label="${count} 条回复">${icon("reply",16)}${count}</span>`,
        `row topic-row ${home && i >= 2 ? "extra-topic" : ""}`);
    }).join("");
  }

  function configRows(list, home = false) {
    return list.map((item,i) => {
      const game = getGame(item.game);
      return go("config/"+item.id, `${cover(game)}<span class="row-text">
        <strong>${esc(game.name)}</strong><span class="meta">${esc(item.title)}${home ? "" : " · "+item.id}</span>
        ${home ? "" : `<span class="tags desktop">${tags(item.tags)}</span>`}</span>
        ${home ? "" : icon("right",16)}`, `row config-row ${home && i > 1 ? "extra-config" : ""}`);
    }).join("") || blank("没有符合条件的配置。");
  }

  function compare(content, hero = false) {
    return `<div class="compare ${hero ? "scenery" : "picture"}">
      <div class="art">${content()}</div><div class="art ungraded">${content()}</div>
      <div class="divider"><span>${icon("split",20)}</span></div>
      <input type="range" min="${hero ? 50 : 0}" max="100" aria-label="滑动对比调色效果" value="${hero ? 68 : 50}">
      <span class="art-label">调色对比示意</span>
      ${hero ? "" : action("expand",icon("full",19),"expand",'aria-label="放大画面"')}
    </div>`;
  }

  const findLink = go("search",icon("find",18)+(localPreview ? "游戏名、简称或配置编号" : "搜索游戏或帖子")+icon("arrow",18),"finder");

  function discussions(game) {
    if (!game) return head("最新讨论","forum")+topicRows(store.topics().slice(0,4),{home:true});
    const list = store.topics().filter(t=>t.game === game.id);
    return head("玩家分享与讨论","forum?game="+game.id) +
      (list.length ? topicRows(list) : discussionStatus() || blank("还没有讨论，欢迎分享这款游戏的配置和画面体验。"));
  }

  function homeIntro() {
    const scene = localPreview ? compare(() => art.scene(),true) :
      `<div class="scenery" aria-hidden="true"><div class="art">${art.scene()}</div></div>`;
    const title = `<h1>${siteName}</h1><p class="tagline">A 卡玩家的 OptiScaler 交流社区</p>`;
    const shortcuts = localPreview ? `
      <div class="jumps">${["guides","configs","forum","links"].map((k,i) => go(k,square(k,i)+labels[k])).join("")}</div>
      ${go("guide/start",icon("guides",18)+"新手入门 · 第一次使用 OptiScalerNR"+icon("right",16),"compact-intro")}` : "";
    return `<div class="hero desktop">${scene}
      <div class="copy">${title}
        <p class="intro-line">分享风格码，交流超分技术，折腾游戏画质。</p>
        <div class="flow">
          ${go("games",icon("games",19)+"浏览游戏库","btn")}
          ${go("forum",icon("forum",18)+"去逛逛社区","btn translucent")}
        </div>
      </div>
    </div>
    <section class="mobile portal-intro">
      <div class="banner"><div class="art" aria-hidden="true">${art.scene(true)}</div>
        <div class="banner-title">${title}</div>${findLink}</div>
      ${shortcuts}
    </section>`;
  }

  function publicHome() {
    const picks = games.slice(0,3).map((game,i) => go("game/"+game.id,
      cover(game)+`<span class="row-text"><strong>${esc(game.name)}</strong><span class="meta">${esc(game.genre)}</span></span>`,
      "row library-pick"+(i === 2 ? " extra-config" : ""))).join("");
    return homeIntro()+`
    <div class="home-grid">
      <section class="box latest" aria-live="polite" data-discussions>${discussions()}</section>
      <section class="box picks">${head(labels.games,"games")}<div class="picks-list">${picks}</div></section>
    </div>`;
  }

  function home() {
    return homeIntro()+`<div class="home-grid">
      <section class="box latest">${head("最新讨论","forum")}${topicRows(store.topics().slice(0,4),{home:true})}</section>
      <section class="box picks">${head(labels.configs,"configs")}<div class="picks-list">${configRows(configs,true)}</div></section>
    </div><div class="three home-learn desktop">${guides.map((g,i) =>
      go("guide/"+g.id,square(["guides","sliders","forum"][i],0)+`<span class="row-text"><small>${esc(g.category)}</small><strong>${esc(g.title)}</strong></span>`,"box lesson")).join("")}</div>`;
  }

  function lookup(placeholder, query) {
    return `<label class="lookup">${icon("find",19)}<input type="search" data-filter="q"
      autocomplete="off" aria-label="${placeholder}" placeholder="${placeholder}" maxlength="120" value="${esc(query)}"></label>`;
  }

  function select(key, title, values, state, groups = []) {
    const options = items => items.map(item => {
      const [value, label] = Array.isArray(item) ? item : [item, item];
      return `<option value="${esc(value)}" ${state.get(key) === value ? "selected" : ""}>${esc(label)}</option>`;
    }).join("");
    const grouped = groups.map(([label, items]) =>
      `<optgroup label="${esc(label)}">${options(items)}</optgroup>`).join("");
    return `<select aria-label="${title}" data-filter="${key}">${options(values)}${grouped}</select>`;
  }

  function forumTagFilter(posts, params) {
    const tags = new Set(posts.flatMap(post => post.tags));
    const grouped = new Map(setupFields.map(field => [field.key, new Set()]));
    for (const post of posts) {
      for (const {key, tag} of setupTags(post.setup)) {
        if (!tags.has(tag)) grouped.get(key).add(tag);
      }
    }
    const groups = [["自定义标签", [...tags]]];
    for (const {key, label} of setupFields) {
      const items = grouped.get(key);
      if (items.size) groups.push([label, [...items]]);
    }
    return select("tag", "筛选标签", [["", "全部标签"]], params, groups);
  }

  const byGame = params => select("game","筛选游戏",[["","全部游戏"], ...games.map(g => [g.id,g.name])],params);
  const norm = value => String(value ?? "").toLowerCase().normalize("NFKC").replace(/[\s:·-]/g,"").replaceAll("×","x");
  function matches(query,...values) {
    return !query || values.flat().some(value => norm(value).includes(query));
  }
  const gameMatches = (q,g) => g && matches(q,g.name,g.aliases);
  const setupTagNames = post => setupTags(post.setup).map(item => item.tag);
  const postMatches = (q,p) => !q || matches(q,p.title,p.author,p.tags,p.category,setupTagNames(p),localPreview ? [p.body,p.code] : []) ||
    gameMatches(q,getGame(p.game));

  const sourceName = value => value === "Manual" ? "手动添加" : value;
  const platformOptions = gameSources.map(s => [s,sourceName(s)]);
  const installOptions = [["yes","已安装"],["no","未安装"]];
  const dlssLabels = { native: "原生DLSS5", remix: "DLSS5 Remix", announced: "DLSS 5 已公布" };
  const dlssLive = game => game.dlss === "native" || game.dlss === "remix";
  const gameSearch = (q,game) => gameMatches(q,game) || matches(q,game.genre,game.focus,game.presets);
  function globalGameSearch(q,game) {
    if (q === "dlss" || q === "dlss5" || q === "dlss5已上线") return dlssLive(game);
    return gameSearch(q,game) || matches(q,game.presets ? labels.configs : "",dlssLabels[game.dlss]);
  }

  function gameBadges(game) {
    const group = game.presets ? badge(labels.configs) : "";
    const status = game.dlss ? badge(dlssLabels[game.dlss], dlssLive(game) ? 2 : 3) : "";
    return group || status ? `<span class="game-badges">${group}${status}</span>` : "";
  }

  function gameCards(list) {
    const posts = store.topics();
    return `<div class="games-grid">${list.map(game => {
      const nb = posts.filter(item => item.game === game.id).length;
      const nc = configs.filter(item => item.game === game.id).length;
      const record = store.gameRecord(game.id);
      const info = [
        sourceName(record.source), record.installed && (record.installed === "yes" ? "已安装" : "未安装"),
        nc ? nc + " 套配置" : "", nb ? nb + " 篇讨论" : "",
      ].filter(Boolean);
      return go("game/"+game.id, cover(game)+`<span class="row-text">
        <strong>${game.name}</strong>${gameBadges(game)}
        <span class="game-focus">${game.focus}</span>
        ${info.length ? '<span class="meta">'+info.join(" · ")+'</span>' : ""}
      </span>`,"box game-card");
    }).join("")}</div>`;
  }

  const gamesPerPage = 12;

  function gamePagination(keyword,page,pages) {
    if (pages < 2) return "";
    function link(number,label) {
      if (number < 1 || number > pages) return `<button type="button" disabled>${label}</button>`;
      if (number === page) return `<span aria-current="page">${label}</span>`;
      const query = new URLSearchParams();
      if (keyword) query.set("q",keyword);
      if (number > 1) query.set("page",number);
      const search = query.toString();
      return go("games"+(search ? "?"+search : ""),label);
    }
    const numbers = Array.from({length:pages},(_,i)=>link(i+1,i+1)).join("");
    return `<nav class="game-pagination" aria-label="游戏库分页">
      ${link(page-1,"上一页")}${numbers}${link(page+1,"下一页")}</nav>`;
  }

  function gameResults(params) {
    const keyword = (params.get("q") || "").trim();
    const q = norm(keyword);
    const terms = keyword.split(/\s+/).map(norm).filter(Boolean);
    const list = !q ? games : games.filter(game => {
      const match = term => gameSearch(term,game) || matches(term,game.desc);
      return match(q) || (terms.length > 1 && terms.every(match));
    });
    const pages = Math.ceil(list.length / gamesPerPage);
    const requested = Number(params.get("page"));
    const page = Number.isInteger(requested) ? Math.max(1,Math.min(requested,pages)) : 1;
    const start = (page-1)*gamesPerPage;
    const summary = `<div class="game-summary flow spread"><small>共 ${list.length} 款游戏${pages > 1 ? ` · 第 ${page} / ${pages} 页` : ""}</small>
      ${keyword ? action("clear","清空搜索","sub-link") : ""}</div>`;
    if (!list.length) return summary + blank("没有找到相关游戏，换个关键词试试。");
    return summary + gameCards(list.slice(start,start+gamesPerPage)) + gamePagination(keyword,page,pages);
  }

  function gameCatalogue({params}) {
    return heading(labels.games,action("library-info",icon("guides",16)+"收录说明","text-btn"))+
      `<form class="library-search" role="search" aria-label="搜索游戏库">
        ${lookup("搜游戏名、简称或场景",params.get("q"))}
        <button type="submit" class="btn primary">搜索</button>
      </form>
      <div class="results library-results" id="results" tabindex="-1" aria-live="polite">${gameResults(params)}</div>`;
  }

  function guideRows(list) {
    return list.map(guide => go("guide/"+guide.id, square("guides",0)+`<span class="row-text">
      <small>${guide.category}</small><strong>${guide.title}</strong><span class="muted">${guide.desc}</span></span>
      ${icon("right",17)}`,"row guide-row")).join("");
  }

  function results({type,params}) {
    if (type === "games") return gameResults(params);
    const q = norm(params.get("q"));
    const game = params.get("game");
    const tag = params.get("tag");
    const group = params.get("category");
    const sort = params.get("sort");
    const scope = params.get("scope");
    const matchingConfigs = configs.filter(item => (!game || item.game === game) &&
      (!tag || item.tags.includes(tag)) &&
      (matches(q,labels.configs,item.title,item.id,item.tags,item.desc) || gameMatches(q,getGame(item.game))));
    const matchingTopics = store.topics().filter(item => (!game || item.game === game) &&
      (!group || item.category === group) && (!tag || item.tags.includes(tag) || setupTagNames(item).includes(tag)) &&
      (!scope || (scope === "featured" && item.featured) || (scope === "solved" && item.solved)) && postMatches(q,item));

    if (type === "search") {
      const matchingGames = q ? games.filter(g => globalGameSearch(q,g)) : games.filter(g=>configs.some(c=>c.game===g.id));
      const matchingGuides = guides.filter(g => matches(q,g.title,g.desc,g.category,...g.sections.flatMap(s=>[s.title,s.body])));
      const section = (label,html) => `<section class="box">${head(label)}${html}</section>`;
      const examples = localPreview ? `<div class="flow suggestions">${["CP2077","黑猴",configs[0]?.id].filter(Boolean).map(word =>
        action("suggest", esc(word),"chip",`data-word="${esc(word)}"`)).join("")}</div>` : "";
      if (!localPreview && !q) return section("最新讨论",topicRows(store.topics().slice(0,6)));
      const found = [
        matchingGames.length ? gameCards(matchingGames) : "",
        matchingConfigs.length ? section(labels.configs,configRows(matchingConfigs)) : "",
        q && matchingGuides.length ? section("软件教程",guideRows(matchingGuides)) : "",
        q && matchingTopics.length ? section("社区讨论",topicRows(matchingTopics)) : "",
      ];
      return examples+((found.join("") + discussionStatus()) || blank("没有匹配的内容，试试其他关键词。"));
    }

    if (type === "configs") return `<section class="box">${configRows(matchingConfigs)}</section>`;

    const active = (group || "").trim();
    const sections = localPreview ? categories : categories.filter(c => store.topics().some(t => t.category === c));
    const filters = ["",...sections].map(c => action("category",c || "全部",
      "chip", `data-value="${c}" ${pressed(c === active)}`)).join("");
    const lastTime = p => p.lastReplyTime ?? store.thread("topic/"+p.id).at(-1)?.time ?? p.time;
    if (sort === "reply") matchingTopics.sort((a,b)=>lastTime(b)-lastTime(a));
    const count = Math.max(6, Number(params.get("count")) || 6);
    const list = matchingTopics.slice(0,count);
    if (!store.topics().length) return `<section class="box">${topicRows([])}</section>`;
    return `<div class="flow categories" role="group" aria-label="板块">${filters}</div>
      <section class="box">${topicRows(list,{latest:sort === "reply"})}</section>
      ${matchingTopics.length > count ? action("load","加载更多","btn soft centered") : ""}
      ${!matchingTopics.length ? action("clear","清除筛选","btn soft centered") : ""}`;
  }

  function catalogue(route) {
    const { type, params } = route;
    const input = {
      forum:"搜索帖子、作者、显卡或版本",
      configs:"搜索配置名、游戏或编号", search:localPreview ? "搜索游戏、配置编号、教程或帖子" : "搜索游戏或帖子",
    }[type];
    const tagged = type === "forum" ? forumTagFilter(store.topics(),params) :
      select("tag","筛选标签",[["","全部标签"], ...new Set(configs.flatMap(item=>item.tags))],params);
    const status = localPreview ? select("scope","主题状态",[["","全部主题"],["featured","精华主题"],["solved","已解决"]],params) : "";
    const sort = select("sort","主题排序",[["","最新发布"],["reply","最新回复"]],params);
    const more = { forum: byGame(params)+tagged+status+sort, configs: byGame(params)+tagged }[type] || "";
    const publicBoard = type === "forum" && !localPreview
      ? `<a class="text-btn" href="./issues.html">GitHub 公开讨论${icon("right",16)}</a>` : "";
    return `${type === "search" ? back() : ""}${heading(labels[type], publicBoard)}
      <div class="filters" ${type === "forum" && !store.topics().length ? "hidden" : ""}>${lookup(input,params.get("q"))}${more ? '<div class="selects">'+more+'</div>' : ""}</div>
      <div class="results" id="results" aria-live="polite">${results(route)}</div>`;
  }

  function libraryInfo() {
    return panel("游戏库收录说明",`<div class="library-info">
      <h3>${labels.configs}</h3>
      <p>带有「${labels.configs}」标签的游戏在 OptiScalerNR（现名 RedOtter）预设库中有专用预设。其余游戏提供通用档位参考。本站尚未进行实机兼容性测试。</p>
      <h3>DLSS 5 状态</h3>
      <p>「${dlssLabels.native}」表示游戏本身已接入 DLSS 5 的 3D 引导神经网络渲染。「${dlssLabels.remix}」仅限通过 RTX Remix 接入的指定版本。</p>
      <p>「已公布」表示已查到接入计划。暂未确认支持情况的游戏不显示 DLSS 5 标签。</p>
      <h3>安装状态与来源</h3>
      <p>在游戏详情中手动标记。记录仅保存在此浏览器，网站不会扫描设备。</p>
      <small>资料核对日期 · ${catalogueDate}</small></div>`);
  }

  function recordPanel(game) {
    const record = store.gameRecord(game.id);
    const field = (key,label,options) => `<label>${label}<select name="${key}">
      ${[["","未标记"],...options].map(([value,name]) =>
        `<option value="${value}" ${record[key]===value ? "selected" : ""}>${name}</option>`).join("")}
    </select></label>`;
    return panel("本机记录 · "+game.name,`<div class="game-record">
      ${field("installed","OptiScalerNR 安装状态",installOptions)}
      ${field("source","游戏来源",platformOptions)}
      <small>手动标记，仅在本浏览器保存。两项都选「未标记」可清除记录。</small>
      ${action("save-record","保存","btn primary full")}</div>`);
  }

  function gamePage({ entry:game }) {
    const related = configs.filter(x=>x.game===game.id);
    const record = store.gameRecord(game.id);
    const marked = [sourceName(record.source), record.installed && (record.installed==="yes"?"已安装":"未安装")].filter(Boolean);
    const status = {
      native: "游戏已内置 DLSS 5 的 3D 引导神经网络渲染，无需安装 OptiScalerNR。请核对游戏版本、硬件和驱动。",
      remix: `通过 RTX Remix 接入 DLSS 5，${game.edition}。`,
      announced: "NVIDIA 已公布接入计划，实际开放时间以游戏更新为准。",
    }[game.dlss];
    const presets = game.presets || performanceTiers;
    const hint = game.presets ? "上游收录的游戏专用预设方向，供查找和比较。" :
      "上游通用预设的五个性能档位。请先核对游戏兼容性。";
    return `${back()}<section class="box game-title">${cover(game)}
      <div class="row-text"><h1>${game.name}</h1>
        <div class="flow">${gameBadges(game)}<small>${game.genre}</small></div>
        <p class="muted">${esc(game.aliases[0])}</p></div>
      <div class="game-actions">${go("write?game="+game.id,icon("add",17)+"在本游戏发帖","btn primary desktop")}
        ${action("record",icon("pc",16)+(marked.join(" · ") || "标记本机状态"),"btn soft")}</div></section>
      <div class="game-grid">
        <div class="stack">
          <section class="box game-notes">${head("画面对比建议","",action("library-info","收录说明","sub-link"))}
            <h3>${game.focus}</h3><p>${game.desc}</p>
            ${status ? `<div class="support-line"><strong>${dlssLabels[game.dlss]}</strong><p>${status}</p></div>` : ""}
          </section>
          <section class="box" aria-live="polite" data-discussions>${discussions(game)}</section>
        </div>
        <div class="stack game-side">
          <section class="box game-notes">${head(game.presets ? labels.configs+"方向" : "通用档位")}
            <div class="tags">${tags(presets)}</div><p class="muted">${hint}</p>
          </section>
          ${related.length ? `<section class="box">${head(labels.configs)}${configRows(related)}</section>` : ""}
          ${store.find("guide/import") ? go("guide/import",square("guides",0)+"如何导入风格码？"+icon("right",16),"box lesson") : ""}</div>
      </div>`;
  }

  function comments(path) {
    const list = store.thread(path);
    const compose = localPreview ? action("comment",icon("write",16)+"写评论","text-btn desktop") :
      replyLink(path.split("/")[1],"text-btn desktop");
    const rows = list.map((c,i) => {
      const reply = c.parent ? action("locate","回复 @"+esc(c.replyTo),"quote-ref",`data-id="${esc(c.parent)}"`) : "";
      return `<article id="c-${esc(c.id)}" class="comment">
        ${face(c.author,(i+1)%4)}<div class="row-text">
          <div class="flow"><strong>${esc(c.author)}</strong><small>${elapsed(c.time)} · ${i+1} 楼</small>
          ${localPreview ? action("reply","回复","sub-link",`data-id="${esc(c.id)}" aria-label="回复 ${esc(c.author)}"`) : ""}</div>
          ${reply}${md(c.body)}</div></article>`;
    }).join("");
    return `<section class="box comments" id="comments">${head("评论 · "+list.length,"",compose)}
      ${rows || blank("还没有评论，欢迎分享使用体验。")}
      <div id="inline-compose"></div></section>`;
  }

  function codeBlock({code}, compact = false) {
    const copy = action("copy-code",icon("copy",16)+"复制风格码","text-btn");
    const raw = `<pre><code>${esc(code)}</code></pre>`;
    const hint = localPreview && window.NRData.codePrefix && code.startsWith(window.NRData.codePrefix) ? "<small>仅供演示，无法导入游戏。</small>" : "";
    if (compact) return `<section class="code-block topic-code">
      <details><summary><strong>风格码</strong><small>OptiScalerNR</small></summary>${raw}</details>
      ${copy}${hint}</section>`;
    return `<section class="code-block"><div class="flow"><strong>风格码</strong>${copy}</div>
      ${raw}${hint}</section>`;
  }

  function topicBody(entry, preview = false) {
    const { body, code } = window.PostTags.splitStyleCode(entry);
    return (code ? codeBlock({code},true) : "") + setupCard(entry.setup,preview) +
      md(preview && !body.trim() ? "暂无内容" : body);
  }

  const share = action("share",icon("links",16)+"复制链接","sub-link");
  function topicPage({ entry:x, path }) {
    const game = getGame(x.game);
    const edit = x.mine && store.logged ? go("edit/"+x.id,icon("write",16)+"编辑帖子","text-btn") : "";
    return `<div class="reading">${back()}<article class="box article">
      <div class="flow byline">${face(x.author)}<strong>${esc(x.author)}</strong>
      <small>${elapsed(x.time)}${x.edited ? " · 已编辑" : ""}</small>${badge(x.category)}${edit}</div>
      <h1>${esc(x.title)}</h1>
      <div class="flow identifiers">${x.featured ? badge("精华",3) : ""}${x.solved ? badge("已解决",2) : ""}
        ${game ? go("game/"+game.id,icon("games",18)+game.name,"text-btn") : ""}
        ${x.tags.map(t=>go("forum?tag="+encodeURIComponent(t),"#"+esc(t),"sub-link")).join("")}</div>
      ${topicBody(x)}
      <div class="flow end">${localPreview ? "" : `<a class="sub-link" href="https://github.com/pangyuworld/nr-config-share/issues/${x.id}">GitHub #${x.id}${icon("external",15)}</a>`}${share}</div>
    </article>${comments(path)}</div>`;
  }

  function picture(game) {
    return `<div class="picture-wrap">${compare(()=>art.cover(game.art))}
      <div class="modes" role="group" aria-label="画面对比">
        ${["原图","对比","调色后"].map((label,i)=>action("image",label,"",`data-mode="${i}" ${pressed(i===1)}`)).join("")}
      </div></div>`;
  }

  function configPage({ entry:x, path }) {
    const game = getGame(x.game);
    return `${back()}<div class="config-grid">
      <article class="box article">${picture(game)}
      <div class="flow byline">${badge(labels.configs,1)}${go("game/"+game.id,game.name,"text-btn")}
        <small>${x.id} · ${x.version}</small></div>
      <h1>${x.title}</h1><div class="tags">${tags(x.tags)}</div>${md(x.body)}
      <details class="change-list"><summary>更新记录</summary>${x.changes.map(c=>`<p><strong>${c.version}</strong>　${c.text}</p>`).join("")}</details>
      <div class="flow spread">${go("guide/import",icon("guides",17)+"导入与还原教程","text-btn")}${share}</div>
      </article>
      <aside class="stack desktop"><div class="box aside-copy">${codeBlock(x)}
        ${action("pc",icon("pc",17)+"电脑上用","btn soft full")}</div>
        <section class="box">${head("更多配置","configs")}${configRows(configs.filter(c=>c.id!==x.id),true)}</section>
      </aside>
      ${comments(path)}
    </div>`;
  }

  function settings() {
    return `<section class="box settings">${head("手机布局")}
      <div class="flow">${["单手门户","紧凑论坛"].map((name,i)=>
        action("layout",name,"chip",`data-compact="${i}" ${pressed(store.compact === Boolean(i))}`)).join("")}</div>
      <p class="muted">手机端可在底部导航和顶部六栏之间切换。</p></section>`;
  }
  function account() {
    return `<div class="reading">${back()}<div class="stack"><div class="box profile">
      ${face(store.viewer)}<div class="row-text"><h1>${store.logged?store.viewer:"访客"}</h1>
      <p class="muted">本地体验账号 · 内容仅保存在当前浏览器</p></div>
      ${store.logged?action("logout","退出登录","btn soft"):action("login","模拟登录","btn primary")}</div>
      ${settings()}
      ${store.logged ? `<section class="box">${head("我的帖子","",go("write",icon("add",16)+"发帖","sub-link"))}
        ${topicRows(store.topics().filter(t=>t.mine))}</section>` : ""}
    </div></div>`;
  }
  function linksPage() {
    const groups = [...new Set(links.map(link=>link.group))];
    return heading("友情链接")+`<div class="three links-grid">${groups.map((group,i)=>{
      const rows = links.filter(item=>item.group===group).map(item=>{
        const body = square("links",i)+`<span class="row-text"><strong>${item.title}</strong>
          <span class="muted">${item.desc}</span></span>`;
        return item.route ? go(item.route,body+icon("right",15),"row") : `<div class="row">${body}</div>`;
      }).join("");
      return `<section class="box">${head(group)}${rows}</section>`;
    }).join("")}</div>`;
  }

  function more() {
    return `<div class="stack reading">${heading("全部栏目")}<div class="box">
      ${tabs.slice(1).map((k,i)=>go(k,square(k,i)+labels[k]+icon("right",18),"row")).join("")}
      ${localPreview ? go("me",square("user",0)+"个人中心"+icon("right",18),"row") : ""}</div>${settings()}</div>`;
  }

  const pages = {
    home: localPreview ? home : publicHome, guides: () => heading(labels.guides)+`<section class="box">${guideRows(guides)}</section>`,
    configs: catalogue, forum: catalogue, games: gameCatalogue, links: linksPage,
    game: gamePage, guide: guidePage, topic: topicPage, config: configPage,
    search: catalogue, me: account, more, write: () => "", edit: () => "",
  };

  function page(route) {
    if (route.type === "topic" && store.issueStatus !== "ready") return `<section class="box">${discussionStatus()}</section>`;
    if (!route.valid) return `<section class="box lost"><h1>找不到这篇内容</h1>${go("home","返回首页","btn primary")}</section>`;
    if (route.type === "topic" && route.entry.summary) {
      const message = route.detailFailed
        ? `<p class="empty" role="alert">暂时无法加载这篇帖子。 ${action("retry-topic","重新加载","text-btn")}</p>`
        : '<p class="empty" role="status">正在加载帖子和评论…</p>';
      return `<div class="reading">${back()}<section class="box">${message}</section></div>`;
    }
    const list = {guides,configs,links}[route.type];
    if (list && !list.length) return heading(labels[route.type])+`<section class="box">${blank("暂无"+labels[route.type])}</section>`;
    return pages[route.type](route);
  }

  function panel(title, content) {
    return `<div class="sheet-head"><h2 id="panel-title">${title}</h2>
      ${action("close",icon("close",20),"mini",'aria-label="关闭"')}</div>${content}`;
  }
  function pcPanel(x) {
    return panel("在电脑上打开",`<div class="panel-id">${x.id}</div>
      <p>在电脑端打开同一版本的本地社区，搜索这个编号，即可找到「${x.title}」。</p>
      ${go("search?q="+x.id,"试试按编号查找"+icon("arrow",18),"btn soft full")}`);
  }
  function guidePage({ entry:g,path }) {
    const i = guides.indexOf(g);
    return `${back()}<div class="guides-grid">
      <aside class="box guide-sidebar desktop">${head("软件教程")}
        ${guides.map(item=>go("guide/"+item.id,item.category,"",current(item===g))).join("")}
      </aside>
      <article class="box article"><div class="flow spread">${badge(g.category)}${share}</div>
        <h1>${g.title}</h1><p class="muted hero-desc">${g.desc}</p>
        ${g.sections.map((item,j)=>`<details class="chapter" id="chapter-${j}" open>
          <summary>${String(j+1).padStart(2,"0")}　${item.title}</summary>${md(item.body)}</details>`).join("")}
        <div class="flow spread guide-pages">
        ${i ? go("guide/"+guides[i-1].id,icon("left",15)+"上一篇","text-btn") : go("guides","全部教程","sub-link")}
        ${go("games",icon("games",18)+"游戏库","text-btn")}
        ${i<guides.length-1?go("guide/"+guides[i+1].id,"下一篇"+icon("right",15),"text-btn"):go("write?category=问题求助","去提问","text-btn")}</div>
      </article>
      <aside class="box guide-sidebar desktop">${head("本页目录")}
        ${g.sections.map((s,j)=>action("chapter",s.title,"",`data-index="${j}"`)).join("")}
      </aside>
      ${comments(path)}
    </div>`;
  }

  return { siteName, labels, header, dock, page, results, panel, pcPanel, codeBlock, topicBody, picture, getGame, composeUrl,
    recordPanel, libraryInfo, discussions, forumTagFilter };
})();
