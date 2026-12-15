"use strict";

window.NREditor = (() => {
  const { setupFields } = window.NRData;
  // Keep a tab-local fallback if storage is disabled or full.
  const unsaved = new Map();

  function loadDraft(key) {
    if (unsaved.has(key)) return unsaved.get(key);
    try {
      const draft = JSON.parse(localStorage.getItem(key));
      return draft && typeof draft.body === "string" ? draft : null;
    } catch {
      return null;
    }
  }

  function storeDraft(key, draft) {
    try {
      if (draft) localStorage.setItem(key, JSON.stringify(draft));
      else localStorage.removeItem(key);
      unsaved.delete(key);
      return true;
    } catch {
      unsaved.set(key, draft);
      return false;
    }
  }

  const fields = `
    <label class="ed-field">标题
      <input name="title" aria-label="标题" maxlength="256" required placeholder="一句话说明主题">
    </label>
    <div class="ed-meta">
      <label class="ed-field">关联游戏<select aria-label="关联游戏" name="game"></select></label>
      <label class="ed-field">帖子分类<select aria-label="帖子分类" name="category"></select></label>
    </div>
    <details class="ed-section ed-style-code">
      <summary>
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
          <path d="M7 7l-5 5 5 5m10-10 5 5-5 5M14 4l-4 16"/>
        </svg>
        <span>风格码</span><small></small>
      </summary>
      <label class="ed-field">
        <small>粘贴 OptiScalerNR 风格码，发布后可一键复制。</small>
        <textarea aria-label="风格码" name="code" rows="3" spellcheck="false" autocapitalize="off"
          autocorrect="off" placeholder="在这里粘贴完整风格码"></textarea>
      </label>
    </details>
    <label class="ed-field">标签（选填）
      <input aria-label="标签" name="tags" maxlength="620" placeholder="如 写实、夜景、低饱和，用顿号或逗号分隔">
    </label>
    <details class="ed-section ed-setup">
      <summary>
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
          <rect x="2" y="4" width="20" height="13" rx="2"/><path d="M12 17v4m-5 0h10"/>
        </svg>
        <span>主机配置与软件版本</span>
        <small class="ed-setup-count"></small>
      </summary>
      <div class="ed-setup-options">
        <p></p>
        <label hidden><input type="checkbox" name="omitSetup">本帖不附带配置</label>
      </div>
      <div class="ed-meta">
        ${setupFields.map(({key, label, hint, options}) => `
          <label class="ed-field">${label}
            <input name="${key}" aria-label="${label}" maxlength="64" autocomplete="off" spellcheck="false"
              placeholder="${hint}" ${options ? 'list="choices-' + key + '"' : ""}>
            ${options ? `<datalist id="choices-${key}">${options.map(value => `<option value="${value}"></option>`).join("")}</datalist>` : ""}
          </label>`).join("")}
      </div>
      <button class="ed-collapse" type="button">收起配置</button>
    </details>`;

  const toolbar = `
    <div class="ed-toolbar" role="group" aria-label="Markdown 格式">
      <button type="button" data-format="b" aria-label="加粗" title="加粗"><b>B</b></button>
      <button type="button" data-format="i" aria-label="斜体" title="斜体"><i>I</i></button>
      <button type="button" data-format="heading" aria-label="二级标题" title="二级标题">H₂</button>
      <button type="button" data-format="quote" aria-label="引用" title="引用">❞</button>
      <button type="button" data-format="code" aria-label="代码" title="代码">&lt;/&gt;</button>
      <button type="button" data-format="k" aria-label="链接" title="链接">
        <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="2" stroke-linecap="round" aria-hidden="true">
          <path d="M9 14a5 5 0 0 0 7 0l5-5a5 5 0 0 0-7-7l-3 3M15 10a5 5 0 0 0-7 0l-5 5a5 5 0 0 0 7 7l3-3"/>
        </svg>
      </button>
      <button type="button" class="ed-image" disabled aria-label="图片上传暂未开放">
        <svg width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m4 19 5-5 3 3 5-6 4 5"/>
        </svg>
        图片上传暂未开放
      </button>
    </div>`;

  function format(area, action) {
    const { value, selectionStart: start, selectionEnd: end } = area;
    const selected = value.slice(start, end);
    const newline = start && value[start - 1] !== "\n" ? "\n" : "";
    const patterns = {
      b: ["**", "加粗文字", "**"],
      i: ["*", "斜体文字", "*"],
      heading: [newline + "## ", "小标题", "\n"],
      quote: [newline + "> ", "引用内容", "\n"],
      code: selected.includes("\n") ? [newline + "```\n", "代码", "\n```\n"] : ["`", "代码", "`"],
      k: ["[", "链接文字", "](https://)"],
    };
    const [before, hint, after] = patterns[action];
    let text = selected || hint;
    if (action === "quote") text = text.replaceAll("\n", "\n> ");
    const replacement = before + text + after;
    if (value.length - selected.length + replacement.length > area.maxLength) return false;
    area.setRangeText(replacement, start, end);
    area.focus();
    const from = start + before.length;
    if (action === "k" && selected) area.setSelectionRange(from + text.length + 2, from + text.length + 10);
    else area.setSelectionRange(from, from + text.length);
    area.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  }

  function parseTags(input) {
    const tags = new Map();
    for (const piece of input.split(/[,，、]/u)) {
      const label = piece.trim().normalize("NFC");
      const key = label.toLowerCase();
      if (label && !tags.has(key)) tags.set(key, label);
    }
    return [...tags.values()];
  }

  function mount(host, options) {
    const { mode, initial = {}, editing, replyTo, isLoggedIn, onCancel, onSubmit } = options;
    const post = mode === "post";
    const publication = options.publication === true;
    const key = "nr:editor:v1:" + mode + ":" + options.draftKey;
    const draft = options.restoredDraft ?? loadDraft(key);
    const form = document.createElement("form");
    const intent = editing ? "保存修改" : post ? "发布帖子" : replyTo ? "发布回复" : "发布评论";
    form.className = post ? "ed-form ed-post" : "ed-form ed-comment";
    form.noValidate = true;
    form.innerHTML = `
      <div class="ed-bar">
        <button type="button" class="ed-cancel">${post ? "取消" : "收起"}</button>
        ${post ? '<h1 class="ed-caption"></h1>' : '<h3 class="ed-caption"></h3>'}
        <button type="button" class="ed-preview-toggle" aria-pressed="false">预览</button>
      </div>
      <div class="ed-fields">
        ${post ? fields : ""}
        <label class="ed-field">
          <span class="ed-label">${post ? "正文" : "评论内容"}<span>Markdown</span></span>
          <textarea name="body" aria-label="${post ? "正文" : "评论内容"}" required rows="${post ? 7 : 3}" maxlength="65536"></textarea>
        </label>
        ${toolbar}
      </div>
      <article class="ed-preview" hidden>
        <div class="ed-byline"></div>
        <h2></h2>
        <div class="ed-preview-body${post ? "" : " markdown-body"}"></div>
      </article>
      <div class="ed-end">
        <div class="ed-message" role="status"></div>
        <button type="submit" class="ed-submit"></button>
      </div>`;
    const get = selector => form.querySelector(selector);
    const controls = form.elements;
    const status = get(".ed-message");
    const preview = get(".ed-preview");
    const toggle = get(".ed-preview-toggle");
    const submit = get(".ed-submit");
    const body = controls.namedItem("body");
    const code = controls.namedItem("code");
    const game = controls.namedItem("game");
    const setup = get(".ed-setup");
    const omitSetup = controls.namedItem("omitSetup");
    const controller = new AbortController();
    const listen = { signal: controller.signal };
    let autoFilled = !draft && !editing;
    let busy = false;
    let leavingForLogin = false;
    let confirmPublication = false;
    const customGame = "__custom__";
    let customGameInput;
    const gameValue = () => game.value === customGame ? customGameInput.value.trim() : game.value;
    get(".ed-caption").textContent = post ? (editing ? "编辑帖子" : "发布帖子") : (replyTo ? "回复 " + replyTo : "写评论");

    function message(text, error = false) {
      status.textContent = text;
      status.classList.toggle("ed-error", error);
    }

    function configure() {
      if (!post) {
        body.placeholder = replyTo ? "写下你的回复" : "分享你的想法";
        return;
      }
      if (customGameInput) customGameInput.parentElement.hidden = game.value !== customGame;
      const category = controls.namedItem("category").value;
      get(".ed-style-code summary small").textContent = code.value.trim() ? "已填写" : "选填";
      body.placeholder = {
        风格码分享: "介绍适用场景、画面效果和调校思路",
        问题求助: "描述遇到的问题、复现步骤和尝试过的调整",
      }[category] || "写下你想讨论的内容";
      const count = setupFields.filter(({key}) => controls.namedItem(key).value.trim()).length;
      const skipped = omitSetup.checked;
      get(".ed-setup-count").textContent = skipped ? "本帖不附带" :
        count ? (autoFilled ? "已带入 " : "已填 ") + count + " 项" : "选填";
      omitSetup.parentElement.hidden = editing || (!count && !skipped);
      setup.querySelector(".ed-meta").hidden = skipped;
      setup.querySelector("p").textContent = editing ? "修改只影响这篇帖子。" :
        skipped ? "本帖不展示配置，之前保存的配置保持不变。" :
        "发布后自动记住配置，下次在此浏览器发帖时带入。游戏版本按游戏保存。";
    }

    const content = post ? window.PostTags.splitStyleCode(draft ?? initial) : draft ?? initial;
    if (post) {
      const { categories, games } = window.NRData;
      const category = controls.namedItem("category");
      game.add(new Option("不指定游戏", ""));
      for (const g of games) game.add(new Option(g.name, g.id));
      if (publication) {
        game.add(new Option("其他游戏", customGame));
        const field = document.createElement("label");
        field.className = "ed-field";
        field.textContent = "游戏名称";
        customGameInput = Object.assign(document.createElement("input"), { name: "customGame", maxLength: 100 });
        field.append(customGameInput);
        get(".ed-meta").after(field);
        get(".ed-image").outerHTML = '<small>可粘贴从 GitHub 复制的图片 Markdown。</small>';
      }
      for (const label of categories) category.add(new Option(label, label));
      code.value = content.code;
      get(".ed-style-code").open = Boolean(code.value);
      for (const name of ["title", "game", "category", "tags"]) {
        const input = controls.namedItem(name);
        const value = draft?.[name] ?? initial[name];
        if (typeof value === "string") input.value = value.slice(0, input.maxLength || undefined);
        if (input.tagName === "SELECT" && input.selectedIndex < 0) input.selectedIndex = 0;
        if (name === "tags" && Array.isArray(value)) input.value = value.join("、");
      }
      const savedGame = draft?.game ?? initial.game;
      if (customGameInput && savedGame) {
        if (!game.value) game.value = customGame;
        customGameInput.value = draft?.customGame ?? (game.value === customGame ? savedGame : "");
      }
      // A draft (including intentional blanks) or an edit owns its entire snapshot.
      const versions = { ...options.defaults?.versions };
      let currentGame = gameValue();
      const source = draft ?? (editing ? initial.setup : {
        ...options.defaults?.common, gameVersion: versions[currentGame],
      });
      for (const {key} of setupFields) {
        const value = source?.[key];
        const input = controls.namedItem(key);
        if (typeof value === "string") input.value = value.slice(0, input.maxLength);
      }
      omitSetup.checked = !editing && draft?.omitSetup === "on";
      const version = controls.namedItem("gameVersion");
      function changeGame() {
        // Keep in-progress versions separate while switching games in one draft.
        // If the player typed a version before picking a game, keep it for that first choice.
        const justTyped = !currentGame && version.value && version.value !== versions[currentGame];
        if (!justTyped) versions[currentGame] = version.value;
        currentGame = gameValue();
        if (!justTyped) version.value = versions[currentGame] ?? "";
      }
      game.addEventListener("input", changeGame, listen);
      customGameInput?.addEventListener("change", changeGame, listen);
      setup.querySelector(".ed-meta").addEventListener("input", () => { autoFilled = false; }, listen);
    }
    body.value = content.body ?? "";
    configure();

    function snapshot() {
      const { code, ...values } = Object.fromEntries(new FormData(form));
      if (post) values.body = window.PostTags.formatStyleCode(values.body, code);
      return values;
    }

    function data() {
      const values = snapshot();
      const { title = "", category = "", tags = "", body } = values;
      const selected = post && !values.omitSetup ? setupFields.filter(({ key }) => values[key].trim()) : [];
      return {
        title: title.trim(), game: post ? gameValue() : "", category, tags: parseTags(tags),
        omitSetup: Boolean(values.omitSetup),
        setup: selected.length ? Object.fromEntries(selected.map(({key}) => [key, values[key].trim()])) : undefined,
        body,
      };
    }

    const prompt = () => isLoggedIn() ? (confirmPublication ? "确认" + intent : intent)
      : (publication ? "GitHub 登录后" : "模拟登录后") + intent;
    submit.textContent = prompt();
    message(draft ? "已恢复草稿" : publication ? "发布后会公开显示。" : "仅在本机保存");

    function setBusy(value) {
      busy = value;
      submit.disabled = value;
      if (publication) get(".ed-fields").inert = value;
    }

    if (publication) window.addEventListener("pageshow", event => {
      if (!event.persisted || !leavingForLogin) return;
      leavingForLogin = false;
      setBusy(false);
      message("可以重新发起 GitHub 登录，草稿已保留。");
    }, listen);

    if (options.authorization) {
      setBusy(true);
      message("正在完成 GitHub 登录…");
      options.authorization.then(error => {
        if (controller.signal.aborted) return;
        setBusy(false);
        confirmPublication = !error;
        submit.textContent = prompt();
        message(error?.message ?? "已登录 GitHub，请确认内容后发布。", Boolean(error));
      });
    }

    function changed() {
      configure();
      const saved = storeDraft(key, snapshot());
      message(saved ? "草稿已保存到本机" : "无法写入本机存储，草稿仅在当前页面保留。", !saved);
      submit.textContent = prompt();
    }

    function previewMode(show) {
      get(".ed-fields").hidden = show;
      preview.hidden = !show;
      toggle.textContent = show ? "编辑" : "预览";
      toggle.setAttribute("aria-pressed", String(show));
      if (!show) return;
      const entry = data();
      const gameName = post ? window.NRData.games.find(g => g.id === entry.game)?.name : "";
      get(".ed-byline").textContent = [entry.category, gameName, ...entry.tags.map(t => "#" + t)].filter(Boolean).join(" · ");
      get(".ed-preview h2").textContent = post ? (entry.title || "未填写标题") : "";
      if (post) {
        get(".ed-preview-body").innerHTML = window.NRViews.topicBody(entry, true);
      } else {
        window.PostTags.renderMarkdown(get(".ed-preview-body"), entry.body.trim() ? entry.body : "暂无内容");
      }
    }

    function invalid(field, hint) {
      previewMode(false);
      const input = controls.namedItem(field);
      input.focus();
      input.setCustomValidity(hint);
      input.reportValidity();
      input.setCustomValidity("");
      message(hint, true);
    }

    async function publish(event) {
      event.preventDefault();
      if (busy) return;
      const entry = data();
      if (post && !entry.title) return invalid("title", "请填写帖子标题");
      if (entry.tags.length > 12 || entry.tags.some(t => Array.from(t).length > 50)) {
        return invalid("tags", "最多添加 12 个标签，每个标签不超过 50 个字");
      }
      if (customGameInput && game.value === customGame && !entry.game) return invalid("customGame", "请填写游戏名称");
      if (!publication && !body.value.trim()) return invalid("body", post ? "请填写正文" : "请填写评论内容");
      if (!isLoggedIn()) {
        const saved = snapshot();
        storeDraft(key, saved);
        if (publication) {
          setBusy(true);
          leavingForLogin = true;
          message("正在打开 GitHub 登录…");
          try {
            await options.login(saved);
          } catch (error) {
            leavingForLogin = false;
            message(error.message, true);
            setBusy(false);
          }
          return;
        }
        if (!options.login()) return message("模拟登录失败，草稿已保留", true);
        submit.textContent = "确认" + intent;
        message("已模拟登录，请确认内容后再次提交。");
        return;
      }
      setBusy(true);
      if (publication) message("正在发布…");
      try {
        const result = await onSubmit(entry);
        if (result === false) {
          message("未能保存，请保留草稿并重试。", true);
          return;
        }
        storeDraft(key, null);
        form.reset();
        options.onPublished?.(result);
      } catch (error) {
        message(error.message, true);
      } finally {
        setBusy(false);
        if (publication) submit.textContent = prompt();
      }
    }

    const insert = action => {
      if (!format(body, action)) message("内容过长，请缩短后再添加格式。", true);
    };
    form.addEventListener("input", changed, listen);
    form.addEventListener("keydown", event => {
      // Single-line fields must not publish a draft on a keyboard's Next/Enter key.
      if (event.key === "Enter" && !event.isComposing && event.target.matches("input")) {
        event.preventDefault();
      }
    }, listen);
    form.addEventListener("submit", publish, listen);
    get(".ed-cancel").addEventListener("click", () => onCancel(), listen);
    get(".ed-collapse")?.addEventListener("click", () => {
      setup.open = false;
      setup.querySelector("summary").focus();
      setup.scrollIntoView({ block: "nearest" });
    }, listen);
    toggle.addEventListener("click", () => previewMode(preview.hidden), listen);
    get(".ed-toolbar").addEventListener("click", event => {
      const action = event.target.closest("[data-format]")?.dataset.format;
      if (action) insert(action);
    }, listen);
    body.addEventListener("keydown", event => {
      if (event.isComposing || !event.ctrlKey && !event.metaKey) return;
      const action = event.key.toLowerCase();
      if (!["b", "i", "k"].includes(action)) return;
      event.preventDefault();
      insert(action);
    }, listen);

    host.replaceChildren(form);
    return () => {
      controller.abort();
      form.remove();
    };
  }

  return Object.freeze({ mount });
})();
