// Split the public snapshot from sync_issues.py in a fresh staging directory.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// Use the same setup fields and Markdown metadata parser as the browser.
// No renderer is loaded. Only read the issue's routing marker and metadata.
globalThis.window = {};
await import("../../data.js");
await import("../../post-tags.js");

const validId = id => Number.isSafeInteger(id) && id > 0;
const validDate = value => typeof value === "string" && /^\d{4}-\d\d-\d\dT/.test(value) && Number.isFinite(Date.parse(value));

function publicUser(user) {
  if (user === null) return null;
  if (typeof user?.login !== "string" || !user.login) throw new Error("Invalid GitHub author.");
  return { login: user.login };
}

function visibleComments(comments) {
  const seen = new Set();
  const visible = [];
  for (const comment of comments) {
    if (comment?.minimized || comment?.isMinimized) continue;
    const { id, body, user, created_at, updated_at } = comment ?? {};
    if (!validId(id) || seen.has(id) || typeof body !== "string" || !validDate(created_at) || !validDate(updated_at)) {
      throw new Error("Invalid or duplicate issue comment.");
    }
    seen.add(id);
    visible.push({ id, body, user: publicUser(user), created_at, updated_at });
  }
  return visible;
}

function writeJSON(path, value) {
  const bytes = Buffer.from(JSON.stringify(value) + "\n");
  writeFileSync(path, bytes, { flag: "wx" });
  return bytes.length;
}

function build(input, output) {
  const text = readFileSync(input, "utf8");
  let snapshot;
  try {
    snapshot = JSON.parse(text);
  } catch {
    // JSON.parse errors can include excerpts from a post.
    throw new Error("Invalid issue snapshot JSON.");
  }
  const { repository, synced_at, issues } = snapshot ?? {};
  if (typeof repository !== "string" || !/^[A-Za-z0-9-]+\/[A-Za-z0-9_.-]+$/.test(repository) ||
      !validDate(synced_at) || !Array.isArray(issues)) {
    throw new Error("Invalid issue snapshot.");
  }

  const directory = join(output, "issues");
  mkdirSync(directory, { recursive: true });
  const index = { version: 2, repository, synced_at, issues: [] };
  let detailBytes = 0;
  for (const issue of issues) {
    if (issue?.state === "closed" || (issue && Object.hasOwn(issue, "pull_request"))) continue;
    const { number, state, title, created_at, labels, body, likeCount } = issue ?? {};
    if (state !== "open" || !validId(number) || typeof title !== "string" || !validDate(created_at) ||
        !Array.isArray(labels) || !labels.every(label => typeof label?.name === "string") ||
        !(body === null || typeof body === "string") || !Array.isArray(issue.comments)) {
      throw new Error("Invalid open issue.");
    }

    // A fixed field order keeps revisions stable across key reordering and syncs.
    const metadata = {
      number, state, title, user: publicUser(issue.user), created_at,
      labels: labels.map(({ name }) => ({ name })),
    };
    const comments = visibleComments(issue.comments);
    const detail = { ...metadata, body, comments };
    const revision = createHash("sha256").update(JSON.stringify(detail)).digest("hex").slice(0, 16);
    detailBytes += writeJSON(join(directory, number + ".json"), { ...detail, revision, repository });

    const feedback = window.PostTags.isFeedback({ body, labels });
    const { game, tags, setup = {} } = feedback ? { game: "", tags: [] } : window.PostTags.parseFrontMatter(body);
    const last_comment_at = comments.reduce((latest, comment) =>
      !latest || Date.parse(comment.created_at) > Date.parse(latest) ? comment.created_at : latest, null);
    // Reactions update the list count without invalidating cached post details.
    const likes = !feedback && Number.isSafeInteger(likeCount) && likeCount >= 0 ? { likeCount } : {};
    index.issues.push({
      ...metadata, ...(feedback ? { kind: "feedback" } : {}), game, tags, setup,
      ...likes, comments: comments.length, last_comment_at, revision,
    });
  }
  const indexBytes = writeJSON(join(output, "issues.json"), index);
  console.log("Built %d issues, %d index bytes, %d total bytes.", index.issues.length, indexBytes, indexBytes + detailBytes);
}

if (process.argv.length !== 4) throw new Error("Usage: node build_issue_files.mjs <snapshot.json> <output-directory>");
build(process.argv[2], process.argv[3]);
