"use strict";

window.PostTags = (() => {
  const PRESETS = Object.freeze(["风格码分享", "软件讨论"]);
  const maxTags = 12;
  const maxTagLength = 50;
  const tagKey = (value) => typeof value === "string" ? value.trim().normalize("NFC").toLowerCase() : "";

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

  function readTag(value) {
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
          const tag = readTag(value.slice(start, index));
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
      const tag = readTag(value);
      return tag === null ? null : [tag];
    }

    const tags = [];
    for (const line of lines) {
      const item = /^[ \t]*-[ \t]+(.+)$/.exec(line);
      const tag = item ? readTag(item[1]) : null;
      if (tag === null) return null;
      tags.push(tag);
    }
    return tags;
  }

  // A rule at the top of a Markdown document remains content unless there is a tag field.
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
    for (const entry of fields) {
      if (entry.name === "tags" || entry.name === "labels") {
        hasTagField = true;
        const values = readTagField(entry);
        if (values === null) return { malformed: true };
        tags.push(...values);
        notes.push(...entry.lines.filter((line) => /^\s*#/.test(line)));
      } else {
        notes.push(entry.heading, ...entry.lines);
      }
    }
    if (!hasTagField) return null;
    const body = rest.slice(closing.index + closing[0].length).replace(/^\r?\n/, "");
    return { body, tags, notes };
  }

  function parseFrontMatter(markdown) {
    const body = typeof markdown === "string" ? markdown : "";
    const header = readFrontMatter(body);
    if (!header || header.malformed) return { body, tags: [] };
    return { body: header.body, tags: uniqueTags(header.tags) };
  }

  function formatIssueBody(markdown, selectedTags, customTags) {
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
    if (!supplied.length && (!header || tags.length === header.tags.length)) return markdown;

    const headerLines = ["---", "tags:", ...tags.map((tag) => `  - ${JSON.stringify(tag)}`)];
    if (header) headerLines.push(...header.notes);
    headerLines.push("---");
    const body = header ? header.body : markdown;
    return body ? `${headerLines.join("\n")}\n\n${body}` : headerLines.join("\n");
  }

  const renderer = typeof window.markdownit === "function" ? window.markdownit({ html: false, linkify: false }) : null;
  if (renderer) {
    renderer.validateLink = (url) => /^https?:\/\//i.test(url);
    renderer.renderer.rules.link_open = (tokens, index, options, env, self) => {
      tokens[index].attrSet("target", "_blank");
      tokens[index].attrSet("rel", "noopener noreferrer nofollow ugc");
      return self.renderToken(tokens, index, options);
    };
    renderer.renderer.rules.image = (tokens, index, options, env, self) =>
      renderer.utils.escapeHtml(self.renderInlineAsText(tokens[index].children, options, env));
  }

  function renderMarkdown(element, markdown) {
    if (renderer) element.innerHTML = renderer.render(markdown);
    else element.textContent = markdown;
  }

  return Object.freeze({ PRESETS, tagKey, uniqueTags, parseFrontMatter, formatIssueBody, renderMarkdown });
})();
