"""Export the fields of open public issues used by the Pages frontend."""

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


def public_issues(repository_path, token):
    page = 1
    while True:
        query = urlencode({"state": "open", "sort": "created", "direction": "desc", "per_page": 100, "page": page})
        entries, pagination = get_json(f"{repository_path}/issues?{query}", token)
        for issue in entries:
            if issue.get("state") != "open" or "pull_request" in issue:
                continue
            user = issue.get("user")
            yield {
                "number": issue["number"],
                "title": issue["title"],
                "body": issue.get("body"),
                "state": issue["state"],
                "user": {"login": user["login"]} if user else None,
                "created_at": issue["created_at"],
                "labels": [{"name": label["name"]} for label in issue["labels"]],
            }
        if 'rel="next"' not in pagination:
            return
        page += 1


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
    print(f"Collected {len(issues)} open public issues.")


if __name__ == "__main__":
    main(sys.argv[1])
