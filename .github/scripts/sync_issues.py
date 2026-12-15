"""Export open public issues and their visible comments for the Pages frontend."""

from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import sys
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, Request, build_opener


class RejectRedirects(HTTPRedirectHandler):
    """Keep request credentials at the configured GitHub API origin."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def get_json(path, token):
    request = Request(
        f"https://api.github.com{path}",
        headers={
            "Accept": "application/vnd.github+json",
            "Authorization": f"Bearer {token}",
            "X-GitHub-Api-Version": "2026-03-10",
        },
    )
    try:
        with build_opener(RejectRedirects()).open(request, timeout=30) as response:
            return json.load(response), response.headers.get("Link", "")
    except HTTPError as error:
        raise SystemExit(f"GitHub API returned HTTP {error.code} for {path}.") from None
    except URLError:
        raise SystemExit(f"Could not connect to the GitHub API for {path}.") from None


def paged_entries(path, token, **params):
    page = 1
    while True:
        query = urlencode({**params, "per_page": 100, "page": page})
        entries, pagination = get_json(f"{path}?{query}", token)
        yield from entries
        if 'rel="next"' not in pagination:
            return
        page += 1


def public_comments(issue_path, token):
    # GitHub returns an issue's comments in ascending ID order.
    for comment in paged_entries(f"{issue_path}/comments", token):
        if comment.get("minimized"):
            continue
        user = comment.get("user")
        yield {
            "id": comment["id"],
            "body": comment.get("body") or "",
            "user": {"login": user["login"]} if user else None,
            "created_at": comment["created_at"],
            "updated_at": comment["updated_at"],
        }


def public_issues(repository_path, token):
    issues_path = f"{repository_path}/issues"
    for issue in paged_entries(issues_path, token, state="open", sort="created", direction="desc"):
        if issue.get("state") != "open" or "pull_request" in issue:
            continue
        number = issue["number"]
        user = issue.get("user")
        comments = []
        if issue.get("comments") != 0:
            comments = list(public_comments(f"{issues_path}/{number}", token))
        item = {
            "number": number,
            "title": issue["title"],
            "body": issue.get("body"),
            "state": issue["state"],
            "user": {"login": user["login"]} if user else None,
            "created_at": issue["created_at"],
            "labels": [{"name": label["name"]} for label in issue["labels"]],
            "comments": comments,
        }
        reactions = issue.get("reactions")
        count = reactions.get("+1") if isinstance(reactions, dict) else None
        if type(count) is int and count >= 0:
            item["likeCount"] = count
        yield item


def main(output_path):
    repository = os.environ["GITHUB_REPOSITORY"]
    if not re.fullmatch(r"[A-Za-z0-9-]+/[A-Za-z0-9_.-]+", repository):
        raise SystemExit("GITHUB_REPOSITORY is not a valid repository name.")
    repository_path = f"/repos/{repository}"
    metadata, _ = get_json(repository_path, os.environ["REPO_TOKEN"])
    if metadata.get("visibility") != "public" or metadata.get("private") is not False:
        raise SystemExit("Only public issue data may be exported.")

    issues = list(public_issues(repository_path, os.environ["ISSUES_TOKEN"]))
    snapshot = {
        "repository": repository,
        "synced_at": datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z"),
        "issues": issues,
    }
    Path(output_path).write_text(json.dumps(snapshot, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Collected {len(issues)} open public issues and {sum(len(issue['comments']) for issue in issues)} comments.")


if __name__ == "__main__":
    main(sys.argv[1])
