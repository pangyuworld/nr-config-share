import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../.github/scripts/build_issue_files.mjs", import.meta.url));
const repository = "test/forum";
const created_at = "2026-12-01T08:00:00Z";
const synced_at = "2026-12-02T00:00:00Z";
const reply = { id: 8, body: "reply-only", user: null, created_at, updated_at: synced_at };
const post = {
  number: 3, title: "帖子", state: "open", user: { login: "author" }, created_at,
  labels: [{ name: "GitHub 标签" }],
  body: [
    "---", 'tags: [风格码分享, "A, B", 风格码分享]', 'game: "燕云十六声"',
    "nr_gpu: RX 9070 XT", 'nr_softwareversion: "1.0"', "---", "",
    "```optiscalernr", "style-only", "```", "", "**body-only**", "",
  ].join("\r\n"),
  comments: [reply],
};
const emptyPost = { ...post, number: 2, user: null, body: null, labels: [], comments: [] };

function run(t, text) {
  const cwd = mkdtempSync(join(tmpdir(), "issue build "));
  t.after(() => rmSync(cwd, { recursive: true }));
  writeFileSync(join(cwd, "input.json"), text);
  const result = spawnSync(process.execPath, [script, "input.json", "output"], { cwd, encoding: "utf8" });
  assert.ifError(result.error);
  assert.doesNotMatch(result.stdout + result.stderr, /-only|帖子|燕云十六声/);
  return { ...result, output: join(cwd, "output") };
}

function build(t, issues, time = synced_at) {
  const { status, stderr, stdout, output } = run(t, JSON.stringify({ repository, synced_at: time, issues }));
  assert.equal(status, 0, stderr);
  const indexFile = join(output, "issues.json");
  const index = JSON.parse(readFileSync(indexFile, "utf8"));
  const files = readdirSync(join(output, "issues"));
  assert.deepEqual(files.sort(), index.issues.map(issue => issue.number + ".json").sort());
  const indexBytes = statSync(indexFile).size;
  const total = files.reduce((bytes, file) => bytes + statSync(join(output, "issues", file)).size, indexBytes);
  assert.match(stdout, new RegExp(indexBytes + " index bytes, " + total + " total bytes"));
  const detail = number => JSON.parse(readFileSync(join(output, "issues", number + ".json"), "utf8"));
  return { index, detail };
}

test("metadata-only index, untouched Markdown and visible replies in separate files", t => {
  const hidden = { ...reply, id: 9, minimized: true, body: "hidden-only", created_at: synced_at };
  const { index, detail } = build(t, [
    { ...post, comments: [reply, hidden] }, { ...post, number: 4, pull_request: {} }, emptyPost,
  ]);
  assert.doesNotMatch(JSON.stringify(index), /-only|optiscalernr|body/);
  const { revision } = index.issues[0];
  assert.match(revision, /^[0-9a-f]{16}$/);
  assert.deepEqual(index.issues[0], {
    number: 3, state: "open", title: post.title, user: post.user, created_at, labels: post.labels,
    game: "燕云十六声", tags: ["风格码分享", "A, B"], setup: { gpu: "RX 9070 XT", softwareVersion: "1.0" },
    comments: 1, last_comment_at: created_at, revision,
  });
  assert.deepEqual(detail(3), { ...post, revision, repository });
  assert.deepEqual(detail(2), { ...emptyPost, revision: index.issues[1].revision, repository });
  assert.equal(index.issues.length, 2);
  assert.equal(index.issues[1].last_comment_at, null);
  assert.deepEqual(index.issues[1].setup, {});
});

test("only changes to the visible post or its comments affect its revision", t => {
  const original = build(t, [post, emptyPost]);
  const hidden = { ...reply, id: 9, isMinimized: true, body: "hidden-only" };
  const next = build(t, [{ ...post, comments: [reply, hidden] }, emptyPost], "2026-12-03T00:00:00Z");
  assert.deepEqual(next.index.issues, original.index.issues);
  assert.deepEqual(next.detail(3), original.detail(3));
  for (const edit of [
    { body: post.body + "改动" },
    { comments: [{ ...reply, body: "新回复" }] },
    { comments: [] },
    { comments: [reply, { ...reply, id: 10, created_at: synced_at }] },
  ]) {
    const changed = build(t, [{ ...post, ...edit }, emptyPost]);
    assert.notEqual(changed.detail(3).revision, original.detail(3).revision);
    assert.equal(changed.detail(3).revision, changed.index.issues[0].revision);
    const comments = edit.comments ?? post.comments;
    assert.equal(changed.index.issues[0].comments, comments.length);
    assert.equal(changed.index.issues[0].last_comment_at, comments.at(-1)?.created_at ?? null);
    assert.deepEqual(changed.detail(2), original.detail(2));
  }
});

test("closing an issue removes its entry and file even when the forum becomes empty", t => {
  const closed = { ...post, state: "closed" };
  assert.deepEqual(build(t, [closed, emptyPost]).index.issues.map(issue => issue.number), [2]);
  for (const issues of [[closed], []]) {
    assert.deepEqual(build(t, issues).index, { version: 2, repository, synced_at, issues: [] });
  }
});

test("malformed data, duplicate IDs and invalid file names stop the build without printing content", t => {
  for (const issues of [
    [{ ...post, number: "../outside" }], [{ ...post, number: 0 }], [{ ...post, number: 1.5 }],
    [post, post], [{ ...post, comments: [reply, reply] }], [{ ...post, labels: null }],
  ]) {
    assert.notEqual(run(t, JSON.stringify({ repository, synced_at, issues })).status, 0);
  }
  assert.notEqual(run(t, '{"body": "body-only" ???}').status, 0);
});
