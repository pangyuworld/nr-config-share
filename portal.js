"use strict";

(() => {
  const localPreview = window.NRData.preview === true;
  // The site root is the registered callback for both the editor and the boards.
  const query = new URLSearchParams(location.search);
  const returning = query.has("state") && (query.has("code") || query.has("error"));
  const pagesHost = location.hostname === "nr.config.klang.top" || location.hostname.endsWith(".github.io");
  const publication = !localPreview && window.NRPublicPost;
  const writeReturn = returning && pagesHost && publication ? publication.claimReturn(new URL(location.href)) : null;
  if (writeReturn) {
    history.replaceState({ writeLoginAttempted: true }, "", location.pathname + writeReturn.pending.hash);
  } else if (pagesHost && (returning || query.has("auth-region"))) {
    location.replace("./issues.html"+location.search+location.hash);
    return;
  } else if (pagesHost && location.hash === "#compose") {
    const game = query.get("game");
    history.replaceState(null, "", location.pathname + "#/write" + (game ? "?" + new URLSearchParams({ game }) : ""));
  }
  let finishingWriteLogin = Boolean(writeReturn);
  let writeLoginError = "";
  let restoredWrite = writeReturn?.pending;
  const store = window.NRStore;
  const view = window.NRViews;
  const homeTitle = document.title;
  const main = document.getElementById("content");
  const header = document.getElementById("header");
  const dock = document.getElementById("dock");
  const panel = document.getElementById("panel");
  const toast = document.getElementById("toast");
  if (localPreview) document.querySelector("#foot span").textContent = "本地体验版 · 所有内容仅保存在本浏览器";
  const mobile = matchMedia("(max-width: 767px)");
  let route;
  let unmount;
  let closeComposer;
  let focusNewComment = false;
  let timer;

  function notice(text) {
    toast.textContent = text;
    toast.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => { toast.hidden = true; }, 2600);
  }

  function parseLocation() {
    const raw = location.hash.replace(/^#\/?/, "") || "home";
    const [path,query] = raw.split("?");
    const [type, id, rest] = path.split("/");
    const params = new URLSearchParams(query);
    const entry = store.find(type === "edit" ? "topic/"+id : path);
    const valid = (localPreview || !["edit","me"].includes(type)) &&
      rest === undefined && id !== "" && (type === "edit" ? entry?.mine && store.logged :
      (id ? Boolean(entry) : Object.hasOwn(view.labels,type)));
    return { type, id, path, params, entry, valid };
  }

  function renderNav() {
    document.body.classList.toggle("compact", store.compact);
    header.innerHTML = view.header(route);
    dock.innerHTML = view.dock(route);
  }

  function login() {
    if (!store.setLogin(true)) return false;
    renderNav();
    return true;
  }

  function closePanel() {
    closeComposer?.();
    if (panel.open) panel.close();
    panel.replaceChildren();
    panel.className = "";
  }

  function openPanel(content, kind = "") {
    closePanel();
    panel.className = kind;
    panel.innerHTML = content;
    panel.showModal();
  }

  function authDialog() {
    if (!localPreview) return;
    openPanel(view.panel("登录社区", `<p>使用「本地玩家」体验发帖和回复。所有更改仅在当前浏览器保存。</p>
      <button type="button" class="btn primary full" data-action="mock-login">模拟登录</button>`));
  }

  function rememberPage() {
    const state = {
      ...history.state, y: scrollY,
      sections: Array.from(main.querySelectorAll("details"), el => el.open),
      split: main.querySelector(".compare input")?.value,
    };
    history.replaceState(state, "");
    return state;
  }

  function navigate(path, replace = false) {
    const state = rememberPage();
    const next = { depth: (state.depth || 0) + (replace ? 0 : 1), y: 0, from: route.path };
    history[replace ? "replaceState" : "pushState"](next, "", "#/"+path);
    render();
  }

  function back() {
    if (history.state?.depth) history.back();
    else navigate("home", true);
  }

  function leaveWrite() {
    if (history.state?.depth) back();
    else navigate("forum", true);
  }

  function setWriteLoginAttempted(value) {
    history.replaceState({ ...history.state, writeLoginAttempted: value }, "");
  }

  function mountWriteLogin(draft) {
    const controller = new AbortController();
    const listen = { signal: controller.signal };
    unmount = () => controller.abort();
    document.title = "登录后发帖 · " + view.siteName;
    main.innerHTML = '<section class="box reading" aria-labelledby="write-login-title">' +
      '<h1 id="write-login-title">登录后发帖</h1><p role="status" id="write-login-status"></p>' +
      '<div class="flow"><button type="button" class="btn primary" id="write-login">登录 GitHub</button>' +
      '<button type="button" class="btn soft" id="write-cancel">取消</button></div></section>';
    const status = main.querySelector("#write-login-status");
    const login = main.querySelector("#write-login");
    let leaving = false;

    function update(message, busy) {
      status.textContent = message;
      login.disabled = busy;
    }

    async function start() {
      if (login.disabled) return;
      setWriteLoginAttempted(true);
      writeLoginError = "";
      leaving = true;
      update("正在打开 GitHub 授权…", true);
      try {
        await publication.start(location.hash, draft, controller.signal);
      } catch (error) {
        if (controller.signal.aborted) return;
        leaving = false;
        writeLoginError = error.message;
        update(writeLoginError, false);
      }
    }

    login.addEventListener("click", start, listen);
    main.querySelector("#write-cancel").addEventListener("click", leaveWrite, listen);
    window.addEventListener("pageshow", event => {
      if (!event.persisted || !leaving) return;
      leaving = false;
      update("请登录 GitHub 后继续发帖。", false);
    }, listen);

    if (finishingWriteLogin) update("正在完成 GitHub 授权…", true);
    else if (history.state?.writeLoginAttempted) update(writeLoginError || "请登录 GitHub 后继续发帖。", false);
    else start();
  }

  async function completeWriteLogin() {
    try {
      await publication.finish(writeReturn);
    } catch (error) {
      writeLoginError = error.message;
    } finally {
      finishingWriteLogin = false;
      if (route.type === "write") render(history.state?.y || 0);
    }
  }

  function render(y = 0) {
    closePanel();
    unmount?.();
    unmount = null;
    route = parseLocation();
    const editing = route.valid && ["edit","write"].includes(route.type);
    document.body.dataset.page = route.valid ? route.type : "not-found";
    const pendingTopic = route.type === "topic" && store.issueStatus !== "ready";
    const title = pendingTopic ? view.labels.forum :
      route.valid ? route.entry?.title || route.entry?.name || view.labels[route.type] : "内容不存在";
    document.title = route.valid && route.type === "home" ? homeTitle : title + " · " + view.siteName;
    renderNav();
    main.innerHTML = view.page(route);
    if (route.valid && route.type === "topic" && route.entry.summary) {
      const requested = route;
      store.loadTopic(route.entry).then(() => {
        if (route === requested) render(y);
      }, () => {
        if (route !== requested) return;
        requested.detailFailed = true;
        main.innerHTML = view.page(requested);
      });
    }
    if (editing) mountPost();
    const like = main.querySelector("[data-post-like]");
    if (like) {
      const issueNumber = Number(route.id);
      unmount = window.PostLikes.mount(like, {
        issueNumber,
        count: route.entry.likeCount,
        login: () => location.assign(`./issues.html?like=${issueNumber}&from=portal`),
      });
    }
    const saved = history.state;
    main.querySelectorAll("details").forEach((el,i) => {
      if (saved?.sections?.[i] != null) el.open = saved.sections[i];
      else if (mobile.matches && el.matches(".chapter")) el.open = i === 0;
    });
    const slider = main.querySelector(".compare input");
    if (slider && saved?.split != null) split(slider, Number(saved.split));
    if (!store.durable) document.querySelector("#foot span").textContent = "浏览器未开放存储，刷新后更改将丢失";
    if (route.type === "search" && route.valid && !route.params.get("q")) {
      main.querySelector("input")?.focus({ preventScroll: true });
    } else {
      main.focus({ preventScroll: true });
    }
    window.scrollTo(0, y);
    if (saved?.sheet && route.valid && main.querySelector("#comments")) comment(saved.replyId, true);
    if (focusNewComment) {
      focusNewComment = false;
      main.querySelector(".comment:last-of-type")?.scrollIntoView({block:"center"});
    }
  }

  function mountPost() {
    const editing = route.type === "edit";
    const suppliedGame = route.params.get("game")?.trim() ?? "";
    const knownGame = store.gameId(suppliedGame);
    const game = knownGame || (!localPreview && suppliedGame.length <= 100 && !/[\p{Cc}\p{Zl}\p{Zp}]/u.test(suppliedGame) ? suppliedGame : "");
    const category = window.NRData.categories.find(value => value === route.params.get("category"));
    if (publication) {
      if (knownGame && knownGame !== suppliedGame) {
        route.params.set("game", knownGame);
        history.replaceState(history.state, "", "#/write?" + route.params);
      }
      const hash = location.hash;
      const draft = restoredWrite?.hash === hash ? restoredWrite.draft : undefined;
      if (finishingWriteLogin || !publication.session()) {
        mountWriteLogin(draft);
        return;
      }
      const editorRoute = route;
      unmount = window.NREditor.mount(main, {
        mode: "post", publication: true, initial: { game, category },
        draftKey: "public:new:" + game, defaults: publication.defaults(),
        restoredDraft: draft,
        isLoggedIn: () => Boolean(publication.session()),
        login(draft) {
          restoredWrite = { hash, draft };
          setWriteLoginAttempted(false);
          render();
        },
        onCancel: leaveWrite,
        onSubmit: publication.publish,
        onPublished(issue) {
          if (route !== editorRoute) return;
          main.innerHTML = '<section class="box reading publish-result"><h1>帖子已发布</h1><p>社区列表将在同步后显示这篇帖子。</p><p class="flow"><a class="btn primary">查看帖子</a><a class="btn soft" href="#/forum">返回讨论</a></p></section>';
          const link = main.querySelector(".publish-result a");
          link.href = issue.url;
          link.textContent = `查看 Issue #${issue.number}`;
          main.querySelector("h1").tabIndex = -1;
          main.querySelector("h1").focus();
        },
      });
      if (restoredWrite?.hash === hash) restoredWrite = undefined;
      return;
    }
    unmount = window.NREditor.mount(main, {
      mode: "post", editing, login, isLoggedIn: () => store.logged,
      draftKey: editing ? "edit:"+route.id : "new:"+game,
      defaults: editing ? undefined : store.postSetup,
      initial: editing ? route.entry : { game, category }, onCancel: back,
      onSubmit(values) {
        const id = store.saveTopic(values, editing ? route.id : null);
        if (!id) return false;
        if (editing && history.state?.from === "topic/"+id) back();
        else navigate("topic/"+id, true);
        notice(editing ? "修改已保存" : "帖子已发布到本机");
        return true;
      },
    });
  }

  function dismiss() {
    if (history.state?.sheet && closeComposer) history.back();
    else closePanel();
  }

  function comment(replyId, restoring = false) {
    if (!localPreview) return;
    const reply = store.thread(route.path).find(item => item.id === replyId);
    const sheet = mobile.matches || restoring;
    closePanel();
    // A phone's Back gesture should dismiss the sheet before leaving the thread.
    if (sheet && !restoring) history.pushState({ ...rememberPage(), sheet: true, replyId }, "");
    const host = sheet ? panel : document.getElementById("inline-compose");
    const cleanup = window.NREditor.mount(host, {
      mode: "comment", replyTo: reply?.author || "",
      draftKey: route.path + ":" + (replyId || "comment"),
      isLoggedIn: () => store.logged, login, onCancel: dismiss,
      onSubmit(values) {
        if (!store.comment(route.path,values.body,reply)) return false;
        focusNewComment = true;
        if (sheet) dismiss();
        else render(rememberPage().y);
        notice(reply ? "回复已保存" : "评论已保存");
        return true;
      },
    });
    closeComposer = () => { cleanup(); closeComposer = null; };
    if (sheet) {
      panel.className = "compose-sheet";
      panel.querySelector(".ed-caption").id = "panel-title";
      panel.showModal();
    } else host.scrollIntoView({ block: "center" });
    host.querySelector('textarea[name="body"]').focus({ preventScroll: true });
  }

  function filter(key,value) {
    if (key === "clear" || route.type === "games") route.params = new URLSearchParams();
    if (value) route.params.set(key,value);
    else route.params.delete(key);
    if (key !== "count") route.params.delete("count");
    const query = route.params.toString();
    history.replaceState(history.state, "", "#/"+route.path+(query ? "?"+query : ""));
    if (key === "clear") render();
    else {
      const results = document.getElementById("results");
      const focused = document.activeElement;
      const keepFocus = results.contains(focused);
      const previousCount = key === "count" ? results.querySelectorAll(".topic-row").length : 0;
      results.innerHTML = view.results(route);
      if (key === "q" && main.querySelector("input").value !== value) main.querySelector("input").value = value;
      if (keepFocus) {
        const next = key === "count" ? results.querySelectorAll(".topic-row")[previousCount] :
          key === "category" ? results.querySelector('[aria-pressed="true"]') : main.querySelector("input");
        next?.focus({ preventScroll: key !== "count" });
      }
    }
  }

  async function copy(value) {
    try {
      await navigator.clipboard.writeText(value);
      if (panel.open) closePanel();
      notice("已复制到剪贴板");
    } catch {
      openPanel(view.panel("请手动复制", '<textarea readonly rows="4" aria-label="待复制内容"></textarea>'));
      const text = panel.querySelector("textarea");
      text.value = value;
      text.focus();
      text.select();
    }
  }

  function split(input,value) {
    input.value = value;
    const picture = input.closest(".compare");
    picture.style.setProperty("--split",value+"%");
    picture.classList.toggle("flat", value === 0 || value === 100);
    const wrap = picture.closest(".picture-wrap");
    const state = value === 0 ? "调色后" : value === 100 ? "原图" : "对比";
    input.setAttribute("aria-valuetext", state === "对比" ? "原图占 "+value+"%" : state);
    if (!wrap) return;
    picture.querySelector(".art-label").textContent = state+" · 示意";
    wrap.querySelectorAll("[data-mode]").forEach(b => b.setAttribute("aria-pressed", String(b.textContent===state)));
  }

  const actions = {
    back, close: closePanel, login: authDialog,
    "retry-topic": () => location.reload(),
    "mock-login"() {
      closePanel();
      if (login()) { render(scrollY); notice("已登录本地体验账号"); }
      else notice("无法保存登录状态");
    },
    logout() {
      if (store.setLogin(false)) { navigate("home"); notice("已退出本地账号"); }
    },
    layout({compact}) {
      if (store.setCompact(compact === "1")) render(scrollY);
    },
    comment: () => comment(),
    reply: ({id}) => comment(id),
    locate: ({id}) => document.getElementById("c-"+id)?.scrollIntoView({block:"center"}),
    chapter({index}) {
      const section = document.getElementById("chapter-"+index);
      section.open = true;
      section.scrollIntoView({ block: "start" });
    },
    category: ({value}) => filter("category",value),
    clear: () => filter("clear"),
    suggest: ({word}) => filter("q",word),
    load() {
      const step = 6;
      filter("count",String(Math.max(step,Number(route.params.get("count")) || step)+step));
    },
    image: ({mode},el) => split(el.closest(".picture-wrap").querySelector("input"),[100,50,0][Number(mode)]),
    expand(_,el) {
      const value = Number(el.closest(".compare").querySelector("input").value);
      openPanel(view.panel(route.entry.title, view.picture(view.getGame(route.entry.game))), "wide");
      split(panel.querySelector("input"),value);
    },
    code: () => openPanel(view.panel("查看风格码",view.codeBlock(route.entry))),
    pc: () => openPanel(view.pcPanel(route.entry)),
    "copy-code": (_,el) => copy(el.closest(".code-block").querySelector("code").textContent),
    share: () => copy(location.href),
  };

  // A missing file during a migration should not leave a broken thumbnail.
  main.addEventListener("error", ({target}) => {
    if (!target.matches(".cover img[data-cover]")) return;
    const game = view.getGame(target.dataset.cover);
    if (game) target.parentElement.innerHTML = window.NRArt.cover(game.art);
  }, true);

  document.addEventListener("click", event => {
    const el = event.target.closest("a,button");
    if (!el || event.defaultPrevented) return;
    const href = el.getAttribute("href");
    if (href === "#content") {
      event.preventDefault();
      main.focus();
    } else if (href?.startsWith("#/") && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      navigate(href.slice(2), href === location.hash);
    } else if (el.dataset.action) actions[el.dataset.action]?.(el.dataset,el);
  });
  main.addEventListener("submit", event => {
    if (!event.target.matches(".library-search")) return;
    event.preventDefault();
    filter("q",event.target.querySelector("input").value.trim());
    document.getElementById("results").focus({preventScroll:true});
  });
  document.addEventListener("input", ({target,isComposing}) => {
    if (target.matches(".compare input")) split(target,Number(target.value));
    if (!isComposing && target.matches("input[data-filter]")) filter(target.dataset.filter,target.value);
  });
  document.addEventListener("compositionend", ({target}) => {
    if (target.matches("input[data-filter]")) filter(target.dataset.filter,target.value);
  });
  document.addEventListener("change", ({target}) => {
    if (target.matches("select[data-filter]")) filter(target.dataset.filter,target.value);
  });
  panel.addEventListener("cancel", event => { event.preventDefault(); dismiss(); });
  panel.addEventListener("click", event => {
    if (event.target !== panel) return;
    const rect = panel.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dismiss();
  });
  history.scrollRestoration = "manual";
  window.addEventListener("popstate", () => render(history.state?.y || 0));
  window.addEventListener("pageshow", event => {
    if (!event.persisted || !publication || route.type !== "write" || finishingWriteLogin) return;
    const signedIn = Boolean(publication.session());
    if (signedIn && main.querySelector("#write-login-title")) render(history.state?.y || 0);
    if (!signedIn && main.querySelector(".ed-post")) {
      setWriteLoginAttempted(true);
      render(history.state?.y || 0);
    }
  });
  render(history.state?.y || 0);
  if (writeReturn) completeWriteLogin();
  if (!localPreview) store.loadIssues().then(() => {
    // Only update the parts that depend on the snapshot, preserving focus and scroll position.
    if (route.type === "topic") return render(history.state?.y || 0);
    if (!route.valid) return;
    if (["search","forum"].includes(route.type)) {
      if (route.type === "forum") {
        main.querySelector('[data-filter="tag"]').outerHTML = view.forumTagFilter(store.topics(),route.params);
        main.querySelector(".filters").hidden = !store.topics().length;
      }
      main.querySelector("#results").innerHTML = view.results(route);
    } else if (route.type === "home" || route.type === "game") {
      main.querySelector("[data-discussions]").innerHTML = view.discussions(route.entry);
    }
  });
})();
