import { createServer } from "node:http";
import { Readable } from "node:stream";
import service from "./service.mjs";

const internalOrigin = "https://issue-auth.invalid";
const routePrefix = "/issue-auth";
const forwardedHeaders = [
  "origin", "authorization", "content-type",
  "access-control-request-method", "access-control-request-headers",
];

function toRequest(incoming) {
  const url = new URL(incoming.url, internalOrigin);
  if (url.origin !== internalOrigin) throw new TypeError("Invalid request target");
  if (url.pathname === routePrefix || url.pathname.startsWith(`${routePrefix}/`)) {
    url.pathname = url.pathname.slice(routePrefix.length) || "/";
  }

  const headers = new Headers();
  for (const name of forwardedHeaders) {
    const value = incoming.headers[name];
    if (typeof value === "string") headers.set(name, value);
  }

  const options = { method: incoming.method, headers };
  if (incoming.method !== "GET" && incoming.method !== "HEAD") {
    // Cancelling a bounded body read must leave the outgoing socket usable.
    const input = Readable.from(incoming.iterator({ destroyOnReturn: false }));
    options.body = Readable.toWeb(input);
    options.duplex = "half";
  }
  return new Request(url, options);
}

createServer(async (incoming, outgoing) => {
  try {
    const response = await service.fetch(toRequest(incoming), process.env);
    const body = response.body ? Buffer.from(await response.arrayBuffer()) : undefined;
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    outgoing.end(body);
  } catch {
    outgoing.writeHead(500, {
      "Cache-Control": "no-store",
      "Content-Type": "application/json; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    });
    outgoing.end(JSON.stringify({ error: "upstream_error" }));
  } finally {
    if (!incoming.readableEnded && !incoming.destroyed) incoming.resume();
  }
}).listen(9000, "0.0.0.0");
