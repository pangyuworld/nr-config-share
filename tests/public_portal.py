"""Run with python3 -B tests/public_portal.py [chromium webkit]. No network access."""
from pathlib import Path
import re
import sys

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]
BASE = "https://pangyuworld.github.io/nr-config-share/"
REPO = "pangyuworld/nr-config-share"
RAW = "https://raw.githubusercontent.com/"
SNAPSHOT = RAW + REPO + "/refs/heads/issue-data/issues.json"
DATE = "2026-01-01T00:00:00Z"


def snapshot():
    def issue(number, body):
        return {
            "number": number, "state": "open", "title": f"issue-{number}",
            "user": {"login": f"user-{number}"}, "created_at": DATE,
            "body": body, "labels": [], "comments": [],
        }

    linked = issue(42, '---\ngame: "赛博朋克2077"\ntags: [风格码分享, tag-42]\n---\n\n**issue-body**')
    linked["labels"].append({"name": "label-42"})
    linked["comments"].append({
        "id": 71, "created_at": DATE, "updated_at": DATE,
        "body": "**reply-71**", "user": {"login": "user-71"},
    })
    return {"repository": REPO, "synced_at": DATE, "issues": [
        linked, issue(41, "---\ntags: [软件讨论]\n---"),
        dict(issue(40, ""), state="closed"), dict(issue(39, ""), pull_request={}),
    ]}


def check_public(browser, width, mode):
    """Serve the actual static files, bypassing preview.py and its local-only data."""
    failures = []
    reads = []
    payload = snapshot()
    if mode == "empty":
        payload["issues"] = []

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
                return route.fulfill(json=payload, headers={"Access-Control-Allow-Origin": "*"})
            if mode == "offline" and path.startswith(f"https://api.github.com/repos/{REPO}/issues"):
                return route.abort("internetdisconnected")
            if path.startswith(RAW + "pangyuworld/nr-game-covers/") and request.resource_type == "image":
                # The public data boundary can be tested without cloning the image repository.
                return route.fulfill(path=ROOT / "logo.svg", headers={"Access-Control-Allow-Origin": "*"})
        failures.append((request.method, path))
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
                r"legacy-only|模拟登录|本地体验版|本地玩家|NR-(?:DEMO|\d{4})|合作入口暂未开放"))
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
            assert sorted(tags.all_text_contents()) == ["label-42", "tag-42", "软件讨论", "风格码分享"]
            assert sorted(rows.locator(".topic-title").all_text_contents()) == ["issue-41", "issue-42"]
            assert sorted(rows.locator(".meta .badge").all_text_contents()) == ["软件讨论", "风格码分享"]
            expect(rows.locator(".setup-summary")).to_have_count(0)
            visit("topic/42")
            expect(page.locator(".article")).to_contain_text("user-42")
            expect(page.locator(".article .markdown-body strong")).to_have_text("issue-body")
            for tag in ["tag-42", "label-42"]:
                expect(page.locator(".article")).to_contain_text(tag)
            expect(page.locator(".comment")).to_have_count(1)
            expect(page.locator(".comment")).to_contain_text("user-71")
            expect(page.locator(".comment .markdown-body strong")).to_have_text("reply-71")
            expect(page.locator('a[href$="issues.html#reply-42"]').first).to_be_attached()
            page.reload()
            expect(page.locator(".article h1")).to_have_text("issue-42")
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
            page.get_by_role("link", name="发帖", exact=True).click()
            expect(page).to_have_title("GitHub 公开讨论 · 画质折腾局")
            expect(page.locator("#community-heading")).to_have_text("画质折腾局")
            expect(page.locator(".issue-title").first).to_be_visible()
            page.get_by_role("link", name="画质折腾局 首页").click()
            expect(page).to_have_title("画质折腾局 · AMD Radeon 与 OptiScaler 玩家社区")
            expect(rows).to_have_count(2)
    assert not failures, failures


if __name__ == "__main__":
    with sync_playwright() as runtime:
        for engine in sys.argv[1:] or ["chromium"]:
            browser = getattr(runtime, engine).launch()
            try:
                for mode, width in [("fresh", 1280), ("legacy", 390), ("empty", 1280), ("offline", 390)]:
                    check_public(browser, width, mode)
                    print(f"PASS {engine} {width}px: {mode}")
            finally:
                browser.close()
