import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
globalThis.window = { markdownit: require("../markdown-it.min.js") };
await import("../post-tags.js");

const attachmentUrl = "https://github.com/user-attachments/assets/12345678-1234-1234-1234-123456789abc";
const legacyUrl = "https://user-images.githubusercontent.com/123456/987654321-12345678-1234-1234-1234-123456789abc.png";

function render(text) {
  const element = { innerHTML: "" };
  window.PostTags.renderMarkdown(element, text);
  return element.innerHTML;
}

test("GitHub image Markdown and native image tags produce safe inline images", () => {
  const image = `<img src="${attachmentUrl}" alt="画面 &quot;示例&quot;" loading="lazy" referrerpolicy="no-referrer">`;
  const markdown = `![画面 "示例"](${attachmentUrl})`;
  const html = `<img width="1440" height="900" alt='画面 &quot;示例&quot;' src="${attachmentUrl}" />`;
  assert.equal(render(markdown), `<p>${image}</p>\n`);
  assert.equal(render(html), `<p>${image}</p>\n`);
  assert.ok(render(`![旧附件](${legacyUrl})`).includes(`<img src="${legacyUrl}"`));
});

test("other images and HTML remain inert", () => {
  assert.equal(render("![站外图片](https://example.test/example.png)"), "<p>站外图片</p>\n");
  for (const unsafe of [
    `<img src="${attachmentUrl}" onload="alert(1)">`,
    `<img src="${attachmentUrl}" src="https://example.test/example.png">`,
    `<img src="https://example.test/example.png">`,
    `![以查询参数伪装](${attachmentUrl}?q=1)`,
    `![伪装域名](${attachmentUrl.replace("github.com", "github.com.example.test")})`,
    `\`<img src="${attachmentUrl}">\``,
  ]) {
    assert.doesNotMatch(render(unsafe), /<img\b/);
  }
  assert.doesNotMatch(render("<script>alert(1)</script>"), /<script>/);
});
