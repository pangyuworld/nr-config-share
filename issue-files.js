"use strict";

// Both the portal and the GitHub discussion page read the same public files.
window.IssueFiles = (() => {
  const details = new Map();
  const validNumber = value => Number.isSafeInteger(value) && value > 0;
  const sameRepo = (file, repo) => file.repository?.toLowerCase() === repo.toLowerCase();
  const openPost = issue => issue.state === "open" && !Object.hasOwn(issue, "pull_request");
  const validRevision = value => typeof value === "string" && /^[0-9a-f]{16}$/.test(value);
  const validLikeCount = value => Number.isSafeInteger(value) && value >= 0;

  function likeCount(issue) {
    if (validLikeCount(issue?.likeCount)) return issue.likeCount;
    const thumbsUp = issue?.reactions?.["+1"];
    return validLikeCount(thumbsUp) ? thumbsUp : 0;
  }

  function base(repo) {
    if (!/^[a-z0-9-]+\/(?!\.{1,2}$)[a-z0-9_.-]+$/i.test(repo)) throw new Error("Invalid repository");
    return "https://raw.githubusercontent.com/" + repo + "/refs/heads/issue-data/";
  }

  async function readJSON(url, { signal, refresh } = {}) {
    const response = await fetch(url, {
      credentials: "omit", redirect: "error", cache: refresh ? "no-cache" : "default",
      signal: signal ?? AbortSignal.timeout(12000),
    });
    if (!response.ok) throw new Error("Issue data unavailable");
    return response.json();
  }

  function validSummary(issue) {
    return validRevision(issue.revision) && !Object.hasOwn(issue, "body") &&
      Number.isSafeInteger(issue.comments) && issue.comments >= 0 &&
      (issue.comments ? Number.isFinite(Date.parse(issue.last_comment_at)) : issue.last_comment_at === null) &&
      typeof issue.game === "string" && Array.isArray(issue.tags) && issue.tags.every(tag => typeof tag === "string") &&
      issue.setup && typeof issue.setup === "object" && !Array.isArray(issue.setup) &&
      Object.values(issue.setup).every(value => typeof value === "string");
  }

  async function readIndex(repo, options) {
    const file = await readJSON(base(repo) + "issues.json", options);
    // A cached snapshot from before the split already contains every detail.
    const legacy = file.version === undefined || file.version === 1;
    if (!sameRepo(file, repo) || (!legacy && file.version !== 2) || !Array.isArray(file.issues) ||
        !Number.isFinite(Date.parse(file.synced_at))) throw new Error("Invalid issue index");
    const seen = new Set();
    file.issues = file.issues.filter(openPost);
    for (const issue of file.issues) {
      if (!validNumber(issue.number) || seen.has(issue.number) || typeof issue.title !== "string" ||
          !Number.isFinite(Date.parse(issue.created_at)) || !Array.isArray(issue.labels) ||
          !(legacy ? Array.isArray(issue.comments) : validSummary(issue))) throw new Error("Invalid issue entry");
      seen.add(issue.number);
    }
    return file;
  }

  async function readDetail(repo, issue) {
    if (!validNumber(issue.number) || !openPost(issue)) throw new Error("Invalid issue");
    if (Array.isArray(issue.comments)) return issue;
    if (!validRevision(issue.revision)) throw new Error("Invalid issue revision");
    const url = base(repo) + "issues/" + issue.number + ".json?v=" + issue.revision;
    if (!details.get(url)) {
      // Revalidate after a failed read, including a stale 200 response from the CDN.
      const pending = readJSON(url, { refresh: details.has(url) }).then(file => {
        if (!sameRepo(file, repo) || !openPost(file) || file.number !== issue.number ||
            file.revision !== issue.revision || !(file.body === null || typeof file.body === "string") ||
            !Array.isArray(file.comments) || file.comments.length !== issue.comments) {
          throw new Error("Issue detail does not match index");
        }
        return file;
      }).catch(error => {
        details.set(url, null);
        throw error;
      });
      details.set(url, pending);
    }
    return details.get(url);
  }

  return Object.freeze({ readIndex, readDetail, likeCount });
})();
