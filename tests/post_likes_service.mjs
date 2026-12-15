import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash } from "node:crypto";
import service from "../.github/issue-auth/service.mjs";

const origin = "https://nr.config.klang.top";
const env = {
  SESSION_KEY: Buffer.alloc(32, 11).toString("base64url"),
  GITHUB_CLIENT_ID: "synthetic-client",
  GITHUB_CLIENT_SECRET: "synthetic-secret",
};
const post = (path, data, session, requestOrigin = origin) => service.fetch(new Request(`https://site.test${path}`, {
  method: "POST",
  headers: {
    Origin: requestOrigin,
    "Content-Type": "application/json",
    ...(session ? { Authorization: `Bearer ${session}` } : {}),
  },
  body: JSON.stringify(data),
}), env);

async function login() {
  const verifier = Buffer.alloc(32, 5).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const start = await post("/auth/start", { challenge });
  assert.equal(start.status, 200);
  const { state } = await start.json();
  const callback = await post("/auth/session", { code: "synthetic-code", state, verifier });
  assert.equal(callback.status, 200);
  return (await callback.json()).session;
}

function fakeGithub(t, graphql) {
  const calls = [];
  let logins = 0;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url === "https://github.com/login/oauth/access_token") {
      logins++;
      return Response.json({ access_token: `user-token-${logins}` });
    }
    if (url === "https://api.github.com/user") return Response.json({ login: `viewer-${logins}` });
    assert.equal(url, "https://api.github.com/graphql");
    assert.equal(options.method, "POST");
    const call = { ...JSON.parse(options.body), authorization: options.headers.Authorization };
    calls.push(call);
    return graphql(call);
  });
  return calls;
}

const reactions = (count, liked) => [
  { content: "HEART", viewerHasReacted: true, reactors: { totalCount: 10 } },
  { content: "THUMBS_UP", viewerHasReacted: liked, reactors: { totalCount: count } },
];
const issue = overrides => ({
  id: "I_regular", state: "OPEN", body: "Normal discussion", viewerCanReact: true,
  labels: { nodes: [], pageInfo: { hasNextPage: false } },
  reactionGroups: reactions(4, false), ...overrides,
});
const queryResult = issue => Response.json({ data: { repository: { issue } } });

test("current user can read, like and unlike a discussion with one upstream call per action", async t => {
  const calls = fakeGithub(t, call => {
    if (call.query.startsWith("query PostLike")) return queryResult(issue());
    const adding = call.query.includes("addReaction");
    const action = adding ? "addReaction" : "removeReaction";
    return Response.json({ data: { [action]: { reactionGroups: reactions(adding ? 5 : 4, adding) } } });
  });
  const session = await login();
  const read = await post("/issues/42/like", {}, session);
  assert.equal(read.status, 200);
  const { count, liked, target } = await read.json();
  assert.equal(count, 4);
  assert.equal(liked, false);
  assert.match(target, /^[A-Za-z0-9_-]+$/);
  assert.deepEqual(calls[0].variables, { owner: "pangyuworld", repo: "nr-config-share", number: 42, after: null });

  for (const desired of [true, false]) {
    const write = await post("/issues/42/like", { liked: desired, target }, session);
    assert.equal(write.status, 200);
    assert.deepEqual(await write.json(), { count: desired ? 5 : 4, liked: desired, target });
  }
  assert.equal(calls.length, 3);
  for (const call of calls) assert.equal(call.authorization, "Bearer user-token-1");
  for (const call of calls.slice(1)) assert.deepEqual(call.variables.input, { subjectId: "I_regular", content: "THUMBS_UP" });
});

test("target authorization is scoped to both the Issue and the current user", async t => {
  const calls = fakeGithub(t, call => queryResult(issue({
    reactionGroups: reactions(5, true),
  })));
  const first = await login();
  const second = await login();
  const { target } = await (await post("/issues/42/like", {}, first)).json();
  const otherIssue = await post("/issues/44/like", { liked: true, target }, first);
  const otherUser = await post("/issues/42/like", { liked: true, target }, second);
  for (const response of [otherIssue, otherUser]) {
    assert.equal(response.status, 200);
    assert.notEqual((await response.json()).target, target);
  }
  assert.deepEqual(calls.map(call => [call.variables.number, call.authorization]), [
    [42, "Bearer user-token-1"], [44, "Bearer user-token-1"], [42, "Bearer user-token-2"],
  ]);
});

test("feedback, closed Issues and numbers without a discussion cannot be liked", async t => {
  const calls = fakeGithub(t, call => {
    const cases = {
      1: issue({ body: "\uFEFF<!-- nr:feedback -->\r\n\r\nFeedback" }),
      2: issue({ labels: call.variables.after ? {
        nodes: [{ name: "  PLATFORM-FEEDBACK " }], pageInfo: { hasNextPage: false },
      } : { nodes: [{ name: "normal" }], pageInfo: { hasNextPage: true, endCursor: "second-page" } } }),
      3: issue({ state: "CLOSED" }),
      4: null,
    };
    return queryResult(cases[call.variables.number]);
  });
  const session = await login();
  for (const number of [1, 2, 3, 4]) {
    const response = await post(`/issues/${number}/like`, { liked: true }, session);
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: "issue_unavailable" });
  }
  assert.equal(calls.length, 5);
  assert(calls.every(call => call.query.startsWith("query PostLike")));
});

test("origin, session and payload checks happen before calls to GitHub", async t => {
  const calls = fakeGithub(t, () => queryResult(issue()));
  const session = await login();
  const options = await service.fetch(new Request("https://site.test/issues/42/like", {
    method: "OPTIONS", headers: { Origin: origin },
  }), env);
  assert.equal(options.status, 204);
  assert.equal(options.headers.get("access-control-allow-origin"), origin);
  assert.equal((await post("/issues/42/like", {})).status, 401);
  assert.equal((await post("/issues/42/like", {}, session, "https://other.test")).status, 403);
  for (const data of [[], { liked: "true" }, { target: "without-desired-state" }, { issue: "cannot-select-subject" }]) {
    assert.equal((await post("/issues/42/like", data, session)).status, 422);
  }
  assert.equal(calls.length, 0);
});

test("GraphQL failures map to actionable HTTP statuses without upstream detail", async t => {
  fakeGithub(t, call => {
    if (call.variables.number === 41) return Response.json({ errors: [{ type: "RATE_LIMITED", message: "sensitive" }] }, {
      headers: { "Retry-After": "90" },
    });
    if (call.variables.number === 42) return Response.json({ errors: [{ type: "NOT_FOUND", message: "sensitive" }] });
    if (call.variables.number === 43) throw new DOMException("sensitive", "TimeoutError");
    if (call.variables.number === 45) return Response.json({ message: "You have exceeded a secondary rate limit." }, { status: 403 });
    return queryResult(issue({ viewerCanReact: false }));
  });
  const session = await login();
  for (const [number, status, body] of [
    [41, 429, { error: "rate_limited", retry_after: 90 }],
    [42, 404, { error: "issue_unavailable" }],
    [43, 504, { error: "upstream_timeout" }],
    [44, 403, { error: "repository_unavailable" }],
    [45, 429, { error: "rate_limited" }],
  ]) {
    const response = await post(`/issues/${number}/like`, {}, session);
    assert.equal(response.status, status);
    assert.deepEqual(await response.json(), body);
  }
});
