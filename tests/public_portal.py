"""Run with python3 -B tests/public_portal.py [chromium webkit]. Requires Node.js. No network access."""
import json
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]
BASE = "https://pangyuworld.github.io/nr-config-share/"
REPO = "pangyuworld/nr-config-share"
RAW = "https://raw.githubusercontent.com/"
SNAPSHOT = RAW + REPO + "/refs/heads/issue-data/issues.json"
DATE = "2026-01-01T00:00:00Z"
CORS = {"Access-Control-Allow-Origin": "*"}


def snapshot():
    def issue(number, body):
        return {
            "number": number, "state": "open", "title": f"issue-{number}",
            "user": {"login": f"user-{number}"}, "created_at": DATE,
            "body": body, "labels": [], "comments": [],
        }

    linked = issue(42, '---\ngame: "赛博朋克2077"\ntags: [风格码分享, tag-42]\nnr_gpu: "RX 9070 XT"\n---\n\n'
                       '~~~optiscalernr\nexample-style-code\n~~~\n\n**issue-body**')
    linked["labels"].append({"name": "label-42"})
    linked["comments"].append({
        "id": 71, "created_at": "2026-01-03T00:00:00Z", "updated_at": "2026-01-03T00:00:00Z",
        "body": "**reply-71**", "user": {"login": "user-71"},
    })
    return {"repository": REPO, "synced_at": "2026-01-04T00:00:00Z", "issues": [
        linked, dict(issue(41, "---\ntags: [软件讨论]\n---\n\n**retry-body**"), created_at="2026-01-02T00:00:00Z"),
        dict(issue(40, ""), state="closed"), dict(issue(39, ""), pull_request={}),
    ]}


def split_snapshot(payload):
    """Serve the exact files produced by the Action from the offline fixture."""
    with TemporaryDirectory() as folder:
        source = Path(folder) / "snapshot.json"
        output = Path(folder) / "issue-data"
        source.write_text(json.dumps(payload), encoding="utf-8")
        subprocess.run(["node", ROOT / ".github/scripts/build_issue_files.mjs", source, output],
                       check=True, stdout=subprocess.DEVNULL)
        index = json.loads((output / "issues.json").read_bytes())
        assert index["version"] == 2
        details = {}
        for issue in index["issues"]:
            assert "body" not in issue and isinstance(issue["comments"], int)
            number, revision = issue["number"], issue["revision"]
            assert re.fullmatch("[0-9a-f]{16}", revision)
            url = f"{RAW}{REPO}/refs/heads/issue-data/issues/{number}.json?v={revision}"
            details[url] = json.loads((output / "issues" / f"{number}.json").read_bytes())
        return index, details


def check_public(browser, width, mode):
    """Serve the actual static files, bypassing preview.py and its local-only data."""
    failures = []
    reads = []
    detail_reads = []
    details = {}
    pending = None
    payload = snapshot()
    if mode == "empty":
        payload["issues"] = []
    if mode != "v1":
        payload, details = split_snapshot(payload)

    def intercept(route):
        request = route.request
        path = request.url.partition("?")[0].partition("#")[0]
        if request.method == "GET":
            if path.startswith(BASE):
                name = path[len(BASE):] or "index.html"
                if (Path(name).name == name and name != "local-fixtures.js"
                        and (ROOT / name).is_file() and Path(name).suffix in {".html", ".js", ".css", ".svg"}):
                    return route.fulfill(path=ROOT / name)
            if path == SNAPSHOT:
                reads.append(path)
                if mode == "offline":
                    return route.abort("internetdisconnected")
                return route.fulfill(json=payload, headers=CORS)
            if request.url in details:
                detail = details[request.url]
                detail_reads.append(detail["number"])
                if detail["number"] == 41 and detail_reads.count(41) == 1:
                    if width < 768:
                        # The index and detail may reach the CDN at different times.
                        stale = dict(detail, revision="0000000000000000", body="stale-body")
                        return route.fulfill(json=stale, headers=CORS)
                    return route.fulfill(status=503, headers=CORS)
                if pending is not None and detail["number"] == 41:
                    return pending.append(route)
                return route.fulfill(json=detail, headers=CORS)
            if mode == "offline" and path.startswith(f"https://api.github.com/repos/{REPO}/issues"):
                return route.abort("internetdisconnected")
            if path.startswith(RAW + "pangyuworld/nr-game-covers/") and request.resource_type == "image":
                # The public data boundary can be tested without cloning the image repository.
                return route.fulfill(path=ROOT / "logo.svg", headers=CORS)
        failures.append((request.method, request.url))
        route.abort()

    with browser.new_context(viewport={"width": width, "height": 844}, locale="zh-CN",
                             has_touch=width < 768, is_mobile=width < 768, service_workers="block") as context:
        context.route("**/*", intercept)
        context.route_web_socket("**/*", lambda socket: socket.close())
        page = context.new_page()
        page.on("pageerror", lambda error: failures.append(str(error)))
        page.set_default_timeout(5000)
        if mode != "fresh":
            # A browser that visited the previous release can still have a signed-in local profile.
            page.add_init_script("""localStorage.setItem("nr.local.v1", JSON.stringify({
              since:Date.now(), logged:true, topics:[{id:"999",title:"legacy-only",author:"legacy-only",
                body:"legacy-only",tags:["legacy-only"],category:"软件讨论",mine:true,time:Date.now()}],
              comments:{"topic/42":[{id:"77",body:"legacy-only",author:"legacy-only",time:Date.now()}]}
            }))""")

        def visit(route):
            page.goto(BASE + "#/" + route)
            page.wait_for_function("status => window.NRStore?.issueStatus === status",
                                   arg="error" if mode == "offline" else "ready")
            expect(page.locator("body")).to_have_attribute("data-page", route.partition("?")[0].partition("/")[0])
            expect(page).to_have_title(re.compile("画质折腾局"))
            expect(page.locator("body")).not_to_contain_text(re.compile(
                r"legacy-only|stale-body|模拟登录|本地体验版|本地玩家|NR-(?:DEMO|\d{4})|合作入口暂未开放"))
            expect(page.locator('.config-row,.guide-row,a[href^="#/config/"],a[href^="#/guide/"],'
                                '[data-action="mock-login"]')).to_have_count(0)
            expect(page.locator(".game-card").filter(has_text="套配置")).to_have_count(0)
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), route

        visit("home")
        assert reads and not failures, failures
        expect(page.locator("#header")).to_contain_text("画质折腾局", use_inner_text=True)
        if width >= 768:
            expect(page.locator("body")).to_contain_text("Radeon & OptiScaler Community", use_inner_text=True, ignore_case=True)
            expect(page.locator("#content")).to_contain_text("A 卡玩家的 OptiScaler 交流社区", use_inner_text=True)
        expect(page.locator('.picks-list .row[href^="#/game/"]').first).to_be_attached()
        expect(page.locator('a[href$="issues.html#compose"]').first).to_be_attached()
        assert page.evaluate("""() => !NRData.preview && !NRStore.logged && NRData.games.length === 36 &&
            !NRData.configs.length && !NRData.guides.length && !NRData.links.length &&
            !NRData.topics.length && !Object.keys(NRData.comments).length &&
            NRStore.find("topic/999") == null""")
        rows = page.locator(".topic-row")
        tags = page.locator('[data-filter="tag"] option:not([value=""])')
        if mode in {"offline", "empty"}:
            visit("forum")
            expect(rows).to_have_count(0)
            expect(tags).to_have_count(0)
            assert not page.evaluate("NRStore.topics().length")
            if mode == "offline":
                expect(page.locator("#content")).to_contain_text(re.compile("失败|未能|无法|重试|暂时"))
            visit("games")
            expect(page.locator(".game-card")).to_have_count(12)
        else:
            expect(rows).to_have_count(2)
            visit("forum")
            # Direct visits to the forum initially render before the snapshot arrives.
            page.reload()
            expect(rows).to_have_count(2)
            assert sorted(tags.all_text_contents()) == ["label-42", "tag-42", "显卡 · RX 9070 XT", "软件讨论", "风格码分享"]
            assert sorted(rows.locator(".topic-title").all_text_contents()) == ["issue-41", "issue-42"]
            assert sorted(rows.locator(".meta .badge").all_text_contents()) == ["软件讨论", "风格码分享"]
            expect(rows.locator(".setup-summary")).to_contain_text("RX 9070 XT")
            expect(rows.filter(has_text="issue-42").locator(".count")).to_have_text("1")
            expect(rows.filter(has_text="issue-41").locator(".count")).to_have_text("0")
            expect(rows.first).to_contain_text("issue-41")
            visit("forum?sort=reply")
            expect(rows.first).to_contain_text("issue-42")
            expect(rows.first).to_contain_text("回复于")
            visit("search?q=tag-42")
            expect(rows).to_have_count(1)
            expect(rows).to_contain_text("issue-42")
            visit("game/cyberpunk")
            expect(rows).to_have_count(1)
            expect(rows).to_contain_text("issue-42")
            expect(page.locator('a[href*="issues.html?game="][href$="#compose"]').first).to_be_attached()
            for route in ["links", "configs", "guides", "search"]:
                visit(route)
            games = set()
            for n in [1, 2, 3]:
                visit(f"games?page={n}")
                cards = page.locator(".game-card")
                expect(cards).to_have_count(12)
                games.update(cards.evaluate_all("cards => cards.map(c => c.hash)"))
            assert len(games) == 36
            assert not detail_reads and not failures, (detail_reads, failures)

            # Neither a closed post nor a pull request should be readable by guessing IDs.
            for number in [39, 40]:
                page.goto(BASE + f"#/topic/{number}")
                expect(page.locator(".lost")).to_contain_text("找不到这篇内容")
            assert not detail_reads and not failures, (detail_reads, failures)
            visit("topic/42")
            expect(page.locator(".article")).to_contain_text("user-42")
            expect(page.locator(".article .markdown-body strong")).to_have_text("issue-body")
            expect(page.locator(".article .topic-code code")).to_have_text("example-style-code")
            expect(page.locator(".article .setup-card")).to_contain_text("RX 9070 XT")
            for tag in ["tag-42", "label-42"]:
                expect(page.locator(".article")).to_contain_text(tag)
            expect(page.locator(".comment")).to_have_count(1)
            expect(page.locator(".comment")).to_contain_text("user-71")
            expect(page.locator(".comment .markdown-body strong")).to_have_text("reply-71")
            expect(page.locator('a[href$="issues.html#reply-42"]').first).to_be_attached()
            visit("forum")
            rows.filter(has_text="issue-42").click()
            expect(page.locator(".comment .markdown-body strong")).to_have_text("reply-71")
            linked_reads = [42] if details else []
            assert detail_reads == linked_reads, detail_reads
            if details:
                visit("topic/41")
                expect(page.locator("#content")).to_contain_text(re.compile("失败|未能|无法|重试|暂时"))
                if width < 768:
                    page.locator('[data-action="retry-topic"]').click()
                else:
                    visit("forum")
                    expect(rows).to_have_count(2)
                    # A late retry response must not replace a different topic opened in the meantime.
                    pending = []
                    with page.expect_request(lambda request: request.url in details):
                        rows.filter(has_text="issue-41").click()
                    visit("topic/42")
                    held = pending.pop()
                    pending = None
                    held.fulfill(json=details[held.request.url], headers=CORS)
                    page.wait_for_function("() => NRStore.find('topic/41')?.body?.includes('retry-body')")
                    expect(page.locator(".article h1")).to_have_text("issue-42")
                    visit("topic/41")
                expect(page.locator(".article .markdown-body strong")).to_have_text("retry-body")
                expect(page.locator(".comment")).to_have_count(0)
                assert detail_reads == [42, 41, 41], detail_reads
                visit("topic/42")
            page.reload()
            expect(page.locator(".article h1")).to_have_text("issue-42")
            expect(page.locator(".comment .markdown-body strong")).to_have_text("reply-71")
            visit("games")
            # The standalone board starts a separate document with its own request cache.
            detail_reads.clear()
            page.get_by_role("link", name="发帖", exact=True).click()
            expect(page).to_have_title("GitHub 公开讨论 · 画质折腾局")
            expect(page.locator("#community-heading")).to_have_text("画质折腾局")
            card = page.locator(".issue").filter(has_text="issue-42")
            expect(card.locator(".issue-title")).to_be_visible()
            expect(card.locator(".issue-game")).to_contain_text("赛博朋克2077")
            expect(card.locator(".issue-labels")).to_contain_text("tag-42")
            assert not detail_reads, detail_reads
            card.locator("summary").click()
            expect(card.locator(".issue-body strong")).to_have_text("issue-body")
            expect(card.locator(".issue-comment .comment-author")).to_have_text("user-71")
            expect(card.locator(".issue-comment .markdown-body strong")).to_have_text("reply-71")
            card.locator("summary").click()
            card.locator("summary").click()
            expect(card.locator(".issue-body strong")).to_be_visible()
            assert detail_reads == linked_reads, detail_reads
            if details:
                retry = page.locator(".issue").filter(has_text="issue-41")
                retry.locator("summary").click()
                expect(retry.locator(".issue-body")).to_contain_text("失败")
                retry.locator(".issue-body button").click()
                expect(retry.locator(".issue-body strong")).to_have_text("retry-body")
                expect(retry.locator(".issue-comment")).to_have_count(0)
                assert detail_reads == [42, 41, 41], detail_reads
            detail_reads.clear()
            page.goto(BASE + "issues.html?reply-test#reply-42")
            expect(card.locator(".issue-comment")).to_contain_text("reply-71")
            expect(card.locator(".comment-body")).to_be_focused()
            assert detail_reads == linked_reads, detail_reads
            page.get_by_role("link", name="画质折腾局 首页").click()
            expect(page).to_have_title("画质折腾局 · AMD Radeon 与 OptiScaler 玩家社区")
            expect(rows).to_have_count(2)
    assert not failures, failures


if __name__ == "__main__":
    with sync_playwright() as runtime:
        for engine in sys.argv[1:] or ["chromium"]:
            browser = getattr(runtime, engine).launch()
            try:
                for mode, width in [("fresh", 1280), ("legacy", 390), ("v1", 1280),
                                    ("empty", 1280), ("offline", 390)]:
                    check_public(browser, width, mode)
                    print(f"PASS {engine} {width}px: {mode}")
            finally:
                browser.close()
