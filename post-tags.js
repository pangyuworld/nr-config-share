"use strict";

window.PostTags = (() => {
  const PRESETS = Object.freeze(["风格码分享", "软件讨论"]);
  const maxTags = 12;
  const maxTagLength = 50;
  const maxGameLength = 100;
  const feedbackLabel = "platform-feedback";
  const feedbackHeader = /^\uFEFF?<!-- nr:feedback -->[ \t]*(?:\r?\n(?:\r?\n)?|$)/;
  const setupFields = () => window.NRData?.setupFields ?? [];
  const setupName = key => "nr_" + key.toLowerCase();
  const validSetup = value => typeof value === "string" && value.trim() && value.length <= 64 &&
    !/[\p{Cc}\p{Zl}\p{Zp}]/u.test(value);
  const tagKey = (value) => typeof value === "string" ? value.trim().normalize("NFC").toLowerCase() : "";

  function isFeedback(issue) {
    return issue?.kind === "feedback" ||
      (typeof issue?.body === "string" && feedbackHeader.test(issue.body)) ||
      (Array.isArray(issue?.labels) && issue.labels.some(label =>
        tagKey(typeof label === "string" ? label : label?.name) === feedbackLabel));
  }

  function stripFeedbackMarker(markdown) {
    return typeof markdown === "string" ? markdown.replace(feedbackHeader, "") : "";
  }

  function formatFeedbackBody(markdown) {
    return "<!-- nr:feedback -->\n\n" + stripFeedbackMarker(markdown);
  }

  function normalizeTag(value) {
    if (typeof value !== "string") return "";
    const tag = value.trim().normalize("NFC");
    if (/\p{Cc}/u.test(tag) || Array.from(tag).length > maxTagLength) return "";
    return tag;
  }

  function uniqueTags(values) {
    const tags = new Map();
    for (const value of values) {
      const tag = normalizeTag(value);
      const key = tagKey(tag);
      if (key && !tags.has(key)) tags.set(key, tag);
    }
    return [...tags.values()];
  }

  function readScalar(value) {
    const text = value.trim();
    if (text.startsWith('"')) {
      const match = /^("(?:[^"\\]|\\.)*")[ \t]*(?:#.*)?$/.exec(text);
      if (!match) return null;
      try {
        return JSON.parse(match[1]);
      } catch {
        return null;
      }
    }
    if (text.startsWith("'")) {
      const match = /^'((?:[^']|'')*)'[ \t]*(?:#.*)?$/.exec(text);
      return match ? match[1].replace(/''/g, "'") : null;
    }
    if (/^[\[\]{}&*!|>@`#]|:(?:[ \t]|$)/.test(text)) return null;
    const comment = text.search(/[ \t]#/);
    return (comment < 0 ? text : text.slice(0, comment).trimEnd()) || null;
  }

  // Front matter accepts a one-line YAML list, including quoted tags with commas.
  function readInlineTags(value) {
    const tags = [];
    let start = 1;
    let quote = "";
    let started = false;

    for (let index = start; index < value.length; index++) {
      const character = value[index];
      if (quote) {
        if (quote === '"' && character === "\\") index++;
        else if (quote === "'" && character === "'" && value[index + 1] === "'") index++;
        else if (character === quote) quote = "";
        continue;
      }

      if (character === "," || character === "]") {
        if (started) {
          const tag = readScalar(value.slice(start, index));
          if (tag === null) return null;
          tags.push(tag);
        } else if (character === ",") {
          return null;
        }
        if (character === "]") return /^(?:\s*|[ \t]*#.*)$/.test(value.slice(index + 1)) ? tags : null;
        start = index + 1;
        started = false;
      } else if (!started && character !== " " && character !== "\t") {
        started = true;
        if (character === '"' || character === "'") quote = character;
      }
    }
    return null;
  }

  function readTagField(field) {
    const lines = field.lines.filter((line) => !/^\s*(?:#.*)?$/.test(line));
    const value = field.value.trim();
    if (value && !value.startsWith("#")) {
      if (lines.length) return null;
      if (value.startsWith("[")) return readInlineTags(value);
      const tag = readScalar(value);
      return tag === null ? null : [tag];
    }

    const tags = [];
    for (const line of lines) {
      const item = /^[ \t]*-[ \t]+(.+)$/.exec(line);
      const tag = item ? readScalar(item[1]) : null;
      if (tag === null) return null;
      tags.push(tag);
    }
    return tags;
  }

  function normalizeGame(value) {
    return value.trim().normalize("NFC");
  }

  function validGame(value) {
    return value.length <= maxGameLength && !/[\p{Cc}\p{Zl}\p{Zp}]/u.test(value);
  }

  function readTextField(field) {
    if (field.lines.some((line) => !/^\s*(?:#.*)?$/.test(line))) return null;
    const value = field.value.trim();
    if (!value || value.startsWith("#")) return "";
    const text = readScalar(value);
    return text === null ? null : normalizeGame(text);
  }

  // A rule at the top remains Markdown content unless the header contains recognized metadata.
  function readFrontMatter(markdown) {
    const opening = /^\uFEFF?---[ \t]*\r?\n/.exec(markdown);
    if (!opening) return null;
    const rest = markdown.slice(opening[0].length);
    const closing = /^---[ \t]*(?:\r?\n|$)/m.exec(rest);
    if (!closing) return null;

    const fields = [];
    const notes = [];
    let field;
    const metadata = rest.slice(0, closing.index).replace(/\r?\n$/, "");
    for (const line of metadata.split(/\r?\n/)) {
      const entry = /^([\p{L}_][\p{L}\p{N}_.-]*):(?:[ \t]+(.*))?$/u.exec(line);
      if (entry) {
        field = { name: entry[1].toLowerCase(), value: entry[2] ?? "", heading: line, lines: [] };
        fields.push(field);
      } else if (/^\s*(?:#.*)?$/.test(line)) {
        (field?.lines ?? notes).push(line);
      } else if (field && /^(?:[ \t]+|-[ \t]+)/.test(line)) {
        field.lines.push(line);
      } else {
        return null;
      }
    }

    const tags = [];
    let hasTagField = false;
    const gameFields = [];
    const setup = {};
    let game = "";
    let malformedGame = false;
    for (const entry of fields) {
      if (entry.name === "tags" || entry.name === "labels") {
        hasTagField = true;
        const values = readTagField(entry);
        if (values === null) return { malformed: true };
        tags.push(...values);
        notes.push(...entry.lines.filter((line) => /^\s*#/.test(line)));
      } else if (entry.name === "game") {
        gameFields.push(entry);
        const value = readTextField(entry);
        if (value === null) malformedGame = true;
        else game = value;
      } else {
        const field = setupFields().find(item => setupName(item.key) === entry.name);
        const value = field && readTextField(entry);
        if (validSetup(value)) {
          setup[field.key] = value;
          notes.push(...entry.lines.filter(line => /^\s*#/.test(line)));
        } else notes.push(entry.heading, ...entry.lines);
      }
    }
    if (!hasTagField && !gameFields.length && !Object.keys(setup).length) return null;
    const body = rest.slice(closing.index + closing[0].length).replace(/^\r?\n/, "");
    return { body, tags, notes, game, gameFields, hasTagField, malformedGame, setup };
  }

  function parseFrontMatter(markdown) {
    const body = typeof markdown === "string" ? markdown : "";
    const header = readFrontMatter(body);
    if (!header || header.malformed) return { body, tags: [], game: "" };
    const validName = !header.malformedGame && validGame(header.game);
    if (!validName && !header.hasTagField) return { body, tags: [], game: "" };
    return { body: header.body, tags: uniqueTags(header.tags), game: validName ? header.game : "", setup: header.setup };
  }

  function formatIssueBody(markdown, selectedTags, customTags, game = "", setup = {}) {
    const header = readFrontMatter(markdown);
    if (header?.malformed) {
      throw new Error("Markdown 头部标签格式不正确。请用 tags: [标签一, 标签二] 或 Markdown 头部列表格式。");
    }

    const custom = customTags.split(/[,，、\r\n]/u).map((tag) => tag.trim()).filter(Boolean);
    const supplied = [...selectedTags, ...custom];
    const candidates = [...(header?.tags ?? []), ...supplied];
    if (candidates.some((tag) => !normalizeTag(tag))) {
      throw new Error(`每个标签需要包含 1 到 ${maxTagLength} 个字符，请检查空标签和标签长度。`);
    }
    const tags = uniqueTags(candidates);
    if (tags.length > maxTags) throw new Error(`每个帖子最多使用 ${maxTags} 个标签。`);
    const suppliedGame = normalizeGame(game);
    if (!validGame(suppliedGame)) {
      throw new Error(`相关游戏请填写一行文字，最多 ${maxGameLength} 个字符。`);
    }
    // An explicit opt-out also removes recognized settings pasted with a post.
    const omitSetup = setup === null && Object.keys(header?.setup ?? {}).length > 0;
    const settings = omitSetup ? {} : { ...header?.setup };
    for (const { key, label } of setupFields()) {
      if (!setup?.[key]) continue;
      if (!validSetup(setup[key])) throw new Error(`${label}请填写单行文字，最多 64 个字符。`);
      settings[key] = setup[key].trim();
    }
    if (!omitSetup && !supplied.length && !suppliedGame && !Object.keys(settings).length &&
        (!header || tags.length === header.tags.length)) return markdown;

    const headerLines = ["---"];
    if (tags.length || header?.hasTagField) {
      headerLines.push("tags:", ...tags.map((tag) => `  - ${JSON.stringify(tag)}`));
    }
    if (suppliedGame) headerLines.push(`game: ${JSON.stringify(suppliedGame)}`);
    for (const [key,value] of Object.entries(settings)) {
      headerLines.push(`${setupName(key)}: ${JSON.stringify(value)}`);
    }
    for (const field of header?.gameFields ?? []) {
      if (suppliedGame) headerLines.push(...field.lines.filter((line) => /^\s*#/.test(line)));
      else headerLines.push(field.heading, ...field.lines);
    }
    if (header) headerLines.push(...header.notes);
    if (headerLines.length === 1) return header.body;
    headerLines.push("---");
    const body = header ? header.body : markdown;
    return body ? `${headerLines.join("\n")}\n\n${body}` : headerLines.join("\n");
  }

  const githubAssetUrl = /^https:\/\/github\.com\/user-attachments\/assets\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  const legacyImageUrl = /^https:\/\/user-images\.githubusercontent\.com\/\d+\/[a-z0-9_-]+\.(?:avif|bmp|gif|jpe?g|png|svg|tiff?|webp)$/i;
  const githubImageTag = /^<img(?:[ \t]+(?:src|alt|width|height)[ \t]*=[ \t]*(?:"[^"\r\n]*"|'[^'\r\n]*'))+[ \t]*\/?>/i;
  const githubImageAttribute = /[ \t]+(src|alt|width|height)[ \t]*=[ \t]*(?:"([^"]*)"|'([^']*)')/gi;
  const renderer = typeof window.markdownit === "function" ? window.markdownit({ html: false, linkify: false }) : null;

  function isGitHubAttachment(url) {
    return githubAssetUrl.test(url) || legacyImageUrl.test(url);
  }

  function renderAttachment(src, alt) {
    const escapedAlt = renderer.utils.escapeHtml(alt);
    if (!isGitHubAttachment(src)) return escapedAlt;
    const escapedSrc = renderer.utils.escapeHtml(src);
    return `<img src="${escapedSrc}" alt="${escapedAlt}" loading="lazy" referrerpolicy="no-referrer">`;
  }

  function readGitHubImageTag(state, silent) {
    if (state.src[state.pos] !== "<") return false;
    const tag = githubImageTag.exec(state.src.slice(state.pos, state.posMax))?.[0];
    if (!tag) return false;

    // GitHub can generate an img tag with dimensions instead of Markdown.
    const attributes = new Map();
    for (const [, name, quoted, singleQuoted] of tag.matchAll(githubImageAttribute)) {
      const key = name.toLowerCase();
      if (attributes.has(key)) return false;
      attributes.set(key, renderer.utils.unescapeAll(quoted ?? singleQuoted));
    }
    const src = attributes.get("src");
    if (!isGitHubAttachment(src)) return false;

    if (!silent) {
      const token = state.push("github_attachment", "img", 0);
      token.meta = { src, alt: attributes.get("alt") ?? "" };
    }
    state.pos += tag.length;
    return true;
  }

  if (renderer) {
    renderer.validateLink = (url) => /^https?:\/\//i.test(url);
    renderer.renderer.rules.link_open = (tokens, index, options, env, self) => {
      tokens[index].attrSet("target", "_blank");
      tokens[index].attrSet("rel", "noopener noreferrer nofollow ugc");
      return self.renderToken(tokens, index, options);
    };
    renderer.renderer.rules.image = (tokens, index, options, env, self) => {
      const image = tokens[index];
      return renderAttachment(image.attrGet("src"), self.renderInlineAsText(image.children, options, env));
    };
    renderer.inline.ruler.before("html_inline", "github_attachment", readGitHubImageTag);
    renderer.renderer.rules.github_attachment = (tokens, index) => {
      const { src, alt } = tokens[index].meta;
      return renderAttachment(src, alt);
    };
    // Translate markdown-it's table alignment to classes for the local style policy.
    const tableCell = (tokens, index, options, env, self) => {
      const cell = tokens[index];
      const style = cell.attrIndex("style");
      if (style !== -1) {
        const align = /^text-align:(left|center|right)$/.exec(cell.attrGet("style"));
        cell.attrs.splice(style, 1);
        if (align) cell.attrSet("class", "align-" + align[1]);
      }
      return self.renderToken(tokens, index, options);
    };
    renderer.renderer.rules.th_open = tableCell;
    renderer.renderer.rules.td_open = tableCell;
  }

  // Put the dedicated block first so unfinished Markdown in the description
  // (such as a pasted log with an open fence) cannot swallow the style code.
  function formatStyleCode(body, code) {
    if (!code?.trim()) return body;
    let width = 3;
    for (const run of code.matchAll(/`{3,}/g)) width = Math.max(width, run[0].length + 1);
    const fence = "`".repeat(width);
    return fence + "optiscalernr\n" + code + "\n" + fence + "\n\n" + body;
  }

  function formatDiscussionBody(markdown, selectedTags, customTags, game, setup, code) {
    const formatted = formatIssueBody(markdown, selectedTags, customTags, game, setup);
    if (!code?.trim()) return formatted;
    const { body } = parseFrontMatter(formatted);
    const header = formatted.slice(0, formatted.length - body.length);
    const separator = header && !header.endsWith("\n") ? "\n\n" : "";
    return header + separator + formatStyleCode(body, code);
  }

  function splitStyleCode({ body = "", code = "" }) {
    // Earlier local posts and drafts have a separate code field.
    if (code || !renderer || !/optiscalernr/i.test(body)) return { body, code };
    const block = renderer.parse(body, {}).find(token => token.type === "fence" &&
      token.level === 0 && token.info.trim().toLowerCase() === "optiscalernr");
    if (!block || !block.content.trim()) return { body, code: "" };
    const lines = body.split(/\r\n?|\n/);
    const [start, end] = block.map;
    // Markdown also accepts an unfinished fence through EOF. Leave that in the text.
    const closing = /^ {0,3}(`+|~+)[ \t]*$/.exec(lines[end - 1]);
    if (!closing?.[1].startsWith(block.markup)) return { body, code: "" };
    lines.splice(start, end - start + (lines[end] === "" ? 1 : 0));
    return { body: lines.join("\n"), code: block.content.replace(/\n$/, "") };
  }

  function renderMarkdown(element, markdown) {
    if (renderer) element.innerHTML = renderer.render(markdown);
    else element.textContent = markdown;
  }

  return Object.freeze({ PRESETS, tagKey, uniqueTags, parseFrontMatter, formatIssueBody,
    isFeedback, stripFeedbackMarker, formatFeedbackBody, formatStyleCode, formatDiscussionBody, splitStyleCode, renderMarkdown });
})();
