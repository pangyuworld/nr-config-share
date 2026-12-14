const github = "https://github.com";
const githubApi = "https://api.github.com";
const apiVersion = "2026-03-10";
const defaultPages = "https://pangyuworld.github.io/nr-config-share/";
const defaultRepository = "pangyuworld/nr-config-share";
const defaultRepositoryId = "1496407270";
const githubTimeoutMs = 20_000;
const maxSessionSeconds = 28_800;
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const verifierPattern = /^[A-Za-z0-9_-]{43}$/;
const oauthProviderErrors = new Map([
  ["bad_verification_code", ["oauth_code_invalid", 401]],
  ["incorrect_code_verifier", ["oauth_state_invalid", 401]],
  ["incorrect_client_credentials", ["oauth_configuration", 503]],
  ["redirect_uri_mismatch", ["oauth_configuration", 503]],
  ["unverified_user_email", ["oauth_email_unverified", 403]],
  ["access_denied", ["access_denied", 403]],
  ["rate_limit_exceeded", ["rate_limited", 429]],
]);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    let pages;
    try {
      pages = new URL(env.PAGES_URL ?? defaultPages);
      if (pages.protocol !== "https:" || pages.username || pages.password || pages.search || pages.hash) throw new Error();
    } catch {
      return json({ error: "not_configured" }, 503);
    }

    const allowedOrigin = request.headers.get("Origin") === pages.origin ? pages.origin : null;
    const commentPath = /^\/issues\/([1-9]\d*)\/comments$/.exec(url.pathname);
    const issueNumber = Number(commentPath?.[1]);
    const isCommentApi = Number.isSafeInteger(issueNumber);
    const isApi = isCommentApi || ["/auth/start", "/auth/session", "/issues"].includes(url.pathname);
    if (isApi && !allowedOrigin) return json({ error: "access_denied" }, 403);
    if (isApi && request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: responseHeaders(allowedOrigin) });
    }

    const key = await sessionKey(env.SESSION_KEY);
    const repository = env.GITHUB_REPOSITORY ?? defaultRepository;
    const configured = !!(key && env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET
      && /^[A-Za-z0-9-]+\/[A-Za-z0-9_.-]+$/.test(repository));
    if (url.pathname === "/health" && request.method === "GET") {
      return json({ configured }, 200, allowedOrigin);
    }
    if (!configured) return json({ error: "not_configured" }, 503, allowedOrigin);

    if (url.pathname === "/auth/start" && request.method === "POST") {
      return startLogin(request, env, pages, allowedOrigin, key);
    }
    if (url.pathname === "/auth/session" && request.method === "POST") {
      return finishLogin(request, env, pages, repository, allowedOrigin, key);
    }
    if (url.pathname === "/issues" && request.method === "POST") {
      return submitIssue(request, repository, allowedOrigin, key);
    }
    if (isCommentApi && request.method === "POST") {
      return submitComment(request, repository, issueNumber, allowedOrigin, key);
    }
    return json({ error: "not_found" }, 404, allowedOrigin);
  },
};

async function startLogin(request, env, pages, origin, key) {
  const body = await readJson(request, 1024);
  const challenge = body?.challenge;
  if (typeof challenge !== "string" || !verifierPattern.test(challenge)) {
    return json({ error: "oauth_request_invalid" }, 400, origin);
  }

  const verifier = randomString(32);
  const state = await seal(key, "state", { verifier, challenge, exp: secondsNow() + 600 });
  const params = new URLSearchParams({
    client_id: env.GITHUB_CLIENT_ID,
    redirect_uri: pages.href,
    state,
    code_challenge: await digest(verifier),
    code_challenge_method: "S256",
  });
  return json({ authorize_url: `${github}/login/oauth/authorize?${params}`, state }, 200, origin);
}

async function finishLogin(request, env, pages, repository, origin, key) {
  const body = await readJson(request, 8192);
  if (typeof body?.code !== "string" || !body.code || body.code.length > 1024 || /[^\x21-\x7e]/.test(body.code)
      || typeof body.verifier !== "string" || !verifierPattern.test(body.verifier)) {
    return json({ error: "oauth_request_invalid" }, 400, origin);
  }
  const state = await unseal(key, "state", body.state);
  if (!state || state.challenge !== await digest(body.verifier)) return json({ error: "oauth_state_invalid" }, 401, origin);

  let stage = "exchange";
  let signal;
  let upstreamStatus;
  const fail = (error, status) => oauthFailure(stage, error, status, origin, upstreamStatus);
  try {
    const parameters = new URLSearchParams({
      client_id: env.GITHUB_CLIENT_ID,
      client_secret: env.GITHUB_CLIENT_SECRET,
      redirect_uri: pages.href,
      code: body.code,
      code_verifier: state.verifier,
    });
    const repositoryId = env.GITHUB_REPOSITORY_ID ?? (repository === defaultRepository ? defaultRepositoryId : "");
    if (/^\d+$/.test(repositoryId)) parameters.set("repository_id", repositoryId);
    const exchangeStartedAt = secondsNow();
    signal = AbortSignal.timeout(githubTimeoutMs);
    const tokenResponse = await fetch(`${github}/login/oauth/access_token`, {
      method: "POST",
      redirect: "error",
      signal,
      headers: { Accept: "application/json" },
      body: parameters,
    });
    upstreamStatus = tokenResponse.status;
    if (!tokenResponse.ok && oauthRateLimited(tokenResponse)) return fail("rate_limited", 429);
    const token = await readOAuthResponse(tokenResponse);
    const providerError = oauthProviderErrors.get(token?.error);
    if (providerError) return fail(...providerError);
    if (!tokenResponse.ok || token?.error || typeof token?.access_token !== "string" || !token.access_token) {
      return fail("oauth_exchange_unavailable", 502);
    }
    const lifetime = token.expires_in === undefined ? maxSessionSeconds : Math.floor(Number(token.expires_in));
    if (!Number.isFinite(lifetime) || lifetime <= 0) return fail("oauth_exchange_unavailable", 502);
    const expiresAt = exchangeStartedAt + Math.min(maxSessionSeconds, lifetime);
    if (expiresAt <= secondsNow()) return fail("oauth_exchange_unavailable", 502);

    stage = "profile";
    upstreamStatus = undefined;
    signal = AbortSignal.timeout(githubTimeoutMs);
    const profileResponse = await githubRequest("/user", token.access_token, undefined, signal);
    upstreamStatus = profileResponse.status;
    if (!profileResponse.ok && oauthRateLimited(profileResponse)) return fail("rate_limited", 429);
    if (!profileResponse.ok) return fail("oauth_profile_unavailable", 502);
    const profile = await readOAuthResponse(profileResponse);
    if (typeof profile?.login !== "string" || !profile.login || expiresAt <= secondsNow()) {
      return fail("oauth_profile_unavailable", 502);
    }

    stage = "session";
    upstreamStatus = undefined;
    signal = undefined;
    const session = await seal(key, "session", { token: token.access_token, exp: expiresAt });
    return json({ session, login: profile.login, expires_at: expiresAt }, 200, origin);
  } catch (error) {
    const timedOut = error?.name === "TimeoutError" || signal?.reason?.name === "TimeoutError";
    if (stage === "exchange") {
      return fail(timedOut ? "oauth_exchange_timeout" : "oauth_exchange_unavailable", timedOut ? 504 : 502);
    }
    if (stage === "profile") {
      return fail(timedOut ? "oauth_profile_timeout" : "oauth_profile_unavailable", timedOut ? 504 : 502);
    }
    return fail("oauth_configuration", 503);
  }
}

function oauthRateLimited(response) {
  return response.status === 429 || (response.status === 403
    && (response.headers.get("X-RateLimit-Remaining") === "0" || response.headers.has("Retry-After")));
}

async function readOAuthResponse(response) {
  try {
    return await response.json();
  } catch (error) {
    if (error instanceof SyntaxError) return null;
    throw error;
  }
}

function oauthFailure(stage, error, status, origin, upstreamStatus) {
  const reference = crypto.randomUUID();
  console.warn("issue-auth OAuth failure", JSON.stringify({ reference, stage, error, upstreamStatus }));
  return json({ error, reference }, status, origin);
}

function readSession(request, key) {
  const authorization = request.headers.get("Authorization") ?? "";
  return authorization.startsWith("Bearer ") ? unseal(key, "session", authorization.slice(7)) : null;
}

function githubError(response, origin, invalidError, comment = false) {
  const { status, headers } = response;
  if (status === 401) return json({ error: "auth_required" }, 401, origin);
  if (status === 429 || headers.get("X-RateLimit-Remaining") === "0" || headers.has("Retry-After")) {
    return json({ error: "rate_limited" }, 429, origin);
  }
  if (comment && (status === 404 || status === 410)) return json({ error: "issue_unavailable" }, 404, origin);
  if ([403, 404, 410].includes(status)) return json({ error: "repository_unavailable" }, 403, origin);
  if (status === 422) return json({ error: invalidError }, 422, origin);
  return json({ error: "upstream_error" }, 502, origin);
}

async function submitIssue(request, repository, origin, key) {
  const session = await readSession(request, key);
  if (!session) return json({ error: "auth_required" }, 401, origin);

  const input = await readJson(request, 512 * 1024);
  const title = typeof input?.title === "string" ? input.title.trim() : "";
  const body = input?.body;
  if (!title || title.length > 256 || typeof body !== "string" || body.length > 65536) {
    return json({ error: "invalid_issue" }, 422, origin);
  }

  try {
    const response = await githubRequest(`/repos/${repository}/issues`, session.token, { title, body });
    if (!response.ok) return githubError(response, origin, "invalid_issue");

    const issue = await response.json();
    return json({
      number: issue.number,
      title: issue.title,
      body: issue.body,
      state: issue.state,
      created_at: issue.created_at,
      user: issue.user ? { login: issue.user.login } : null,
      labels: (issue.labels ?? []).map((label) => ({ name: label.name })),
    }, 201, origin);
  } catch {
    return json({ error: "upstream_error" }, 502, origin);
  }
}

async function submitComment(request, repository, issueNumber, origin, key) {
  const session = await readSession(request, key);
  if (!session) return json({ error: "auth_required" }, 401, origin);

  const input = await readJson(request, 512 * 1024);
  const body = input?.body;
  if (typeof body !== "string" || body.length > 65536 || !body.trim()) {
    return json({ error: "invalid_comment" }, 422, origin);
  }

  try {
    const issuePath = `/repos/${repository}/issues/${issueNumber}`;
    const issueResponse = await githubRequest(issuePath, session.token);
    if (!issueResponse.ok) return githubError(issueResponse, origin, "invalid_comment", true);
    const issue = await issueResponse.json();
    if (issue?.state !== "open" || Object.hasOwn(issue, "pull_request")) {
      return json({ error: "issue_unavailable" }, 404, origin);
    }

    const response = await githubRequest(`${issuePath}/comments`, session.token, { body });
    if (!response.ok) return githubError(response, origin, "invalid_comment", true);
    const comment = await response.json();
    if (!Number.isSafeInteger(comment?.id) || comment.id <= 0 || typeof comment.body !== "string") {
      return json({ error: "upstream_error" }, 502, origin);
    }
    return json({
      id: comment.id,
      body: comment.body,
      user: typeof comment.user?.login === "string" ? { login: comment.user.login } : null,
      created_at: comment.created_at,
      updated_at: comment.updated_at,
    }, 201, origin);
  } catch {
    return json({ error: "upstream_error" }, 502, origin);
  }
}

function githubRequest(path, token, body, signal = AbortSignal.timeout(githubTimeoutMs)) {
  const headers = {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "X-GitHub-Api-Version": apiVersion,
    "User-Agent": "nr-config-share-issues",
  };
  if (body) headers["Content-Type"] = "application/json";
  return fetch(`${githubApi}${path}`, {
    method: body ? "POST" : "GET",
    redirect: "error",
    signal,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
}

async function readJson(request, maxBytes) {
  if (!request.body || request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return null;
  }
  const reader = request.body.getReader();
  const textDecoder = new TextDecoder();
  let text = "";
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(text + textDecoder.decode());
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return null;
      }
      text += textDecoder.decode(value, { stream: true });
    }
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

function responseHeaders(origin) {
  const headers = new Headers({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff" });
  if (origin) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
    headers.set("Access-Control-Max-Age", "600");
    headers.set("Vary", "Origin");
  }
  return headers;
}

function json(value, status, origin) {
  const headers = responseHeaders(origin);
  headers.set("Content-Type", "application/json; charset=utf-8");
  return new Response(JSON.stringify(value), { status, headers });
}

function secondsNow() {
  return Math.floor(Date.now() / 1000);
}

function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function decodeBase64url(value) {
  return Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/")), (char) => char.charCodeAt(0));
}

function randomString(length) {
  return base64url(crypto.getRandomValues(new Uint8Array(length)));
}

async function digest(value) {
  return base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value))));
}

async function sessionKey(raw) {
  if (typeof raw !== "string" || !verifierPattern.test(raw)) return null;
  try {
    return await crypto.subtle.importKey("raw", decodeBase64url(raw), "AES-GCM", false, ["encrypt", "decrypt"]);
  } catch {
    return null;
  }
}

async function seal(key, purpose, payload) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = new Uint8Array(await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode(`nr-config-share/${purpose}`) },
    key,
    encoder.encode(JSON.stringify(payload)),
  ));
  const combined = new Uint8Array(iv.length + encrypted.length);
  combined.set(iv);
  combined.set(encrypted, iv.length);
  return base64url(combined);
}

async function unseal(key, purpose, value) {
  if (typeof value !== "string" || value.length > 2048 || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
  try {
    const data = decodeBase64url(value);
    if (base64url(data) !== value) return null;
    const decrypted = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: data.subarray(0, 12), additionalData: encoder.encode(`nr-config-share/${purpose}`) },
      key,
      data.subarray(12),
    );
    const payload = JSON.parse(decoder.decode(decrypted));
    return payload.exp > secondsNow() ? payload : null;
  } catch {
    return null;
  }
}
