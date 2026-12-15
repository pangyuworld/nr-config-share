"""Run with python3 -B tests/public_portal.py [chromium webkit]. Requires Node.js. No network access."""
import base64
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory
from urllib.parse import urlencode

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]
BASE = "https://pangyuworld.github.io/nr-config-share/"
REPO = "pangyuworld/nr-config-share"
RAW = "https://raw.githubusercontent.com/"
SNAPSHOT = RAW + REPO + "/refs/heads/issue-data/issues.json"
GITHUB_ISSUES = f"https://api.github.com/repos/{REPO}/issues"
FEEDBACK_URL = BASE + "issues.html?board=feedback"
AUTH_BASE = re.search(r'^\s*authApi:\s*"([^"]+)"', (ROOT / "config.js").read_text(encoding="utf-8"), re.M)[1]
AUTH_KEY = f"issue-auth:{REPO}:session"
DATE = "2026-01-01T00:00:00Z"
CORS = {"Access-Control-Allow-Origin": "*"}
AUTH_CORS = {**CORS, "Access-Control-Allow-Headers": "Authorization, Content-Type",
             "Access-Control-Allow-Methods": "GET, POST, OPTIONS"}


def snapshot():
    def issue(number, body):
        return {
            "number": number, "state": "open", "title": f"issue-{number}",
            "user": {"login": f"user-{number}"}, "created_at": DATE,
            "body": body, "labels": [], "comments": [],
        }

    linked = issue(42, '---\ngame: "赛博朋克2077"\ntags: [风格码分享, tag-42]\nnr_gpu: "RX 9070 XT"\n---\n\n'
                       '~~~optiscalernr\nexample-style-code\n~~~\n\n**issue-body**')
    linked["likeCount"] = 7
    linked["labels"].append({"name": "label-42"})
    linked["comments"].append({
        "id": 71, "created_at": "2026-01-03T00:00:00Z", "updated_at": "2026-01-03T00:00:00Z",
        "body": "**reply-71**", "user": {"login": "user-71"},
    })
    feedback = dict(issue(43, "<!-- nr:feedback -->\n\n**feedback-body**"),
                    title="[平台反馈] issue-43", created_at="2026-01-03T00:00:00Z", likeCount=19)
    feedback["comments"].append({
        "id": 73, "created_at": DATE, "updated_at": DATE, "body": "**feedback-reply**",
        "user": {"login": "user-73"},
    })
    return {"repository": REPO, "synced_at": "2026-01-04T00:00:00Z", "issues": [
        linked, dict(issue(41, "---\ntags: [软件讨论]\n---\n\n**retry-body**"), created_at="2026-01-02T00:00:00Z"),
        dict(issue(40, ""), state="closed"), dict(issue(39, ""), pull_request={}),
        feedback,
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


def serve_static(route, path, base=BASE):
    if not path.startswith(base):
        return False
    name = path[len(base):] or "index.html"
    if (Path(name).name != name or name == "local-fixtures.js"
            or not (ROOT / name).is_file() or Path(name).suffix not in {".html", ".js", ".css", ".svg"}):
        return False
    route.fulfill(path=ROOT / name)
    return True


def check_public(browser, width, mode):
    """Serve the actual static files, bypassing preview.py and its local-only data."""
    failures = []
    reads = []
    detail_reads = []
    details = {}
    pending = None
    payload = snapshot()
    github_issues = {issue["number"]: issue for issue in payload["issues"]}
    api_fallback = False
    if mode == "empty":
        payload["issues"] = []
    if mode != "v1":
        payload, details = split_snapshot(payload)

    def intercept(route):
        request = route.request
        path = request.url.partition("?")[0].partition("#")[0]
        if request.method == "GET":
            if serve_static(route, path):
                return
            if path == AUTH_BASE + "/health":
                return route.fulfill(json={"configured": True, "postLikes": True}, headers=CORS)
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
            if mode == "offline" and path.startswith(GITHUB_ISSUES):
                if not api_fallback:
                    return route.abort("internetdisconnected")
                if path == GITHUB_ISSUES:
                    return route.fulfill(json=[dict(issue, comments=len(issue["comments"]))
                                               for issue in github_issues.values()], headers=CORS)
                if path in {f"{GITHUB_ISSUES}/42", f"{GITHUB_ISSUES}/43"}:
                    issue = github_issues[int(path.rsplit("/", 1)[1])]
                    return route.fulfill(json=dict(issue, comments=len(issue["comments"])), headers=CORS)
                if path == f"{GITHUB_ISSUES}/43/comments":
                    return route.fulfill(json=github_issues[43]["comments"], headers=CORS)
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

        def open_editor(link, target):
            page.evaluate("""([key, base]) => sessionStorage.setItem(key, JSON.stringify({
                base, session: "mock-existing-session", login: "mock-user", expires_at: Date.now() / 1000 + 600
            }))""", [AUTH_KEY, AUTH_BASE])
            link.click()
            expect(page).to_have_url(target)
            expect(page.locator(".ed-post")).to_be_visible()
            page.evaluate("key => sessionStorage.removeItem(key)", AUTH_KEY)

        visit("home")
        assert reads and not failures, failures
        expect(page.locator("#header")).to_contain_text("画质折腾局", use_inner_text=True)
        if width >= 768:
            expect(page.locator("body")).to_contain_text("Radeon & OptiScaler Community", use_inner_text=True, ignore_case=True)
            expect(page.locator("#content")).to_contain_text("A 卡玩家的 OptiScaler 交流社区", use_inner_text=True)
        expect(page.locator('.picks-list .row[href^="#/game/"]').first).to_be_attached()
        expect(page.locator('a[href="#/write"]').first).to_be_attached()
        nav_name = "主导航" if width >= 768 else "底部导航"
        feedback_entry = page.get_by_role("navigation", name=nav_name).get_by_role("link", name="留言板", exact=True)
        expect(feedback_entry).to_have_attribute("href", "./issues.html?board=feedback")
        assert page.evaluate("""() => !NRData.preview && !NRStore.logged && NRData.games.length === 42 &&
            !NRData.configs.length && !NRData.guides.length && !NRData.links.length &&
            !NRData.topics.length && !Object.keys(NRData.comments).length &&
            NRStore.find("topic/999") == null && NRStore.find("topic/43") == null""")
        rows = page.locator(".topic-row")
        tags = page.locator('[data-filter="tag"] option:not([value=""])')
        discussions = page.locator("[data-discussions]")
        if mode in {"offline", "empty"}:
            visit("forum")
            expect(rows).to_have_count(0)
            expect(tags).to_have_count(0)
            assert not page.evaluate("NRStore.topics().length")
            if mode == "offline":
                expect(page.locator("#content")).to_contain_text(re.compile("失败|未能|无法|重试|暂时"))
            visit("games")
            expect(page.locator(".game-card")).to_have_count(12)
            visit("game/cyberpunk")
            expect(rows).to_have_count(0)
            message = "暂时无法加载讨论" if mode == "offline" else "还没有讨论"
            expect(discussions.locator(".empty")).to_contain_text(message)
            page.goto(FEEDBACK_URL)
            expect(page.locator("#community-heading")).to_have_text("留言板")
            expect(page.locator(".issue")).to_have_count(0)
            status = page.locator("#list-status")
            expect(status).to_contain_text(re.compile("无法|失败") if mode == "offline" else "暂无留言")
            if mode == "offline":
                # The same classification must also apply when the raw snapshot is unavailable.
                api_fallback = True
                page.reload()
                expect(page.locator(".issue .issue-title")).to_have_text(["issue-43"])
                page.locator(".issue summary").click()
                expect(page.locator(".issue-body strong")).to_have_text("feedback-body")
                expect(page.locator(".issue-comment .markdown-body strong")).to_have_text("feedback-reply")
                page.goto(BASE + "issues.html#reply-43")
                expect(page.locator(".issue")).to_have_count(2)
                expect(page.locator(".issue[open]")).to_have_count(0)
                expect(page.locator("#submit-status")).not_to_be_empty()
                page.goto(FEEDBACK_URL + "#reply-42")
                expect(page.locator(".issue .issue-title")).to_have_text(["issue-43"])
                expect(page.locator("#submit-status")).not_to_be_empty()
                expect(page.locator(".issue[open]")).to_have_count(0)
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
            expect(rows.filter(has_text="issue-42").locator(".like-count")).to_have_text("7")
            expect(rows.filter(has_text="issue-41").locator(".count")).to_have_text("0")
            expect(rows.first).to_contain_text("issue-41")
            visit("forum?sort=reply")
            expect(rows.first).to_contain_text("issue-42")
            expect(rows.first).to_contain_text("回复于")
            visit("search?q=tag-42")
            expect(rows).to_have_count(1)
            expect(rows).to_contain_text("issue-42")
            visit("search?q=issue-43")
            expect(rows).to_have_count(0)
            visit("game/cyberpunk")
            page.reload()
            expect(page.locator(".game-title h1")).to_have_text("赛博朋克 2077")
            expect(rows).to_have_count(1)
            expect(discussions.locator(".topic-title")).to_have_text("issue-42")
            expect(page.locator("#content")).not_to_contain_text(
                re.compile(r"画面对比建议|标记本机状态|通用档位|大神特调"))
            compose = page.get_by_role("link", name="在本游戏发帖", exact=True).first
            expect(compose).to_be_visible()
            expect(compose).to_have_attribute("href", "#/write?game=cyberpunk")
            open_editor(compose, BASE + "#/write?game=cyberpunk")
            expect(page.locator(".ed-post").get_by_label("关联游戏")).to_have_value("cyberpunk")
            visit("game/wukong")
            expect(rows).to_have_count(0)
            expect(discussions.locator(".empty")).to_contain_text("还没有讨论")
            for route in ["links", "configs", "guides", "search"]:
                visit(route)
            games = set()
            for n, count in enumerate((12, 12, 12, 6), start=1):
                visit(f"games?page={n}")
                cards = page.locator(".game-card")
                expect(cards).to_have_count(count)
                games.update(cards.evaluate_all("cards => cards.map(c => c.hash)"))
            assert len(games) == 42
            assert not detail_reads and not failures, (detail_reads, failures)

            # Direct topic links cannot open pull requests, closed posts, or feedback.
            for number in [39, 40, 43]:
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
            open_editor(page.get_by_role("link", name="发帖", exact=True), BASE + "#/write")
            # The standalone board starts a separate document with its own request cache.
            detail_reads.clear()
            page.goto(BASE + "issues.html")
            expect(page).to_have_title("GitHub 公开讨论 · 画质折腾局")
            expect(page.locator("#community-heading")).to_have_text("画质折腾局")
            board_nav = page.get_by_role("navigation", name="主导航", exact=True)
            expect(board_nav.get_by_role("link")).to_have_count(7)
            expect(board_nav.locator('[aria-current="page"]')).to_have_attribute("href", "./#/forum")
            expect(board_nav).to_be_in_viewport()
            expect(page.locator(".issue")).to_have_count(2)
            expect(page.locator(".issue-list")).not_to_contain_text("issue-43")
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

            detail_reads.clear()
            visit("more")
            page.locator("#content").get_by_role("link", name="留言板", exact=True).click()
            expect(page).to_have_url(FEEDBACK_URL)
            expect(page.locator("#community-heading")).to_have_text("留言板")
            expect(board_nav.get_by_role("link")).to_have_count(7)
            expect(board_nav.locator('[aria-current="page"]')).to_have_attribute("href", "./issues.html?board=feedback")
            expect(board_nav).to_be_in_viewport()
            expect(page.locator(".issue .issue-title")).to_have_text(["issue-43"])
            assert not detail_reads, detail_reads
            feedback = page.locator(".issue")
            feedback.locator("summary").click()
            expect(feedback.locator(".issue-body strong")).to_have_text("feedback-body")
            expect(feedback.locator(".issue-body")).not_to_contain_text("nr:feedback")
            expect(feedback.locator(".issue-comment .markdown-body strong")).to_have_text("feedback-reply")
            expect(feedback.locator(".issue-likes, .post-like-button")).to_have_count(0)
            assert detail_reads == ([43] if details else []), detail_reads
            expect(page.locator("#issue-title")).to_be_visible()
            expect(page.locator("#issue-body")).to_have_attribute("required", "")
            for field in ["#tag-filters", "#related-game", "#custom-tags", "#setup-field", "#style-code-field"]:
                expect(page.locator(field)).to_be_hidden()
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

            detail_reads.clear()
            page.goto(FEEDBACK_URL + "&reply-test#reply-42")
            expect(page.locator(".issue .issue-title")).to_have_text(["issue-43"])
            expect(page.locator("#submit-status")).not_to_be_empty()
            expect(page.locator(".issue[open]")).to_have_count(0)
            page.goto(BASE + "issues.html#reply-43")
            expect(page.locator(".issue")).to_have_count(2)
            expect(page.locator("#submit-status")).not_to_be_empty()
            expect(page.locator(".issue[open]")).to_have_count(0)
            board_nav.locator('a[href="./#/games"]').click()
            expect(page).to_have_url(BASE + "#/games")
            expect(page.locator(".game-card")).to_have_count(12)
            assert not detail_reads, detail_reads
    assert not failures, failures


def check_feedback_submission(browser):
    """Return to the feedback board and reuse its session in the public portal editor."""
    fixture, _ = split_snapshot(snapshot())
    auth_base = None
    state = "mock-feedback-login"
    code = "mock-feedback-code"
    access_session = "mock-feedback-session"
    exchanges = []
    posts = []
    failures = []
    def intercept(route):
        request = route.request
        path = request.url.partition("?")[0]
        if request.method == "GET":
            if serve_static(route, path):
                return
            if path == SNAPSHOT:
                return route.fulfill(json=fixture, headers=CORS)
            if auth_base and path == auth_base + "/health":
                return route.fulfill(json={"configured": True, "postLikes": True}, headers=CORS)
            if path == "https://github.com/login/oauth/authorize":
                # Use a new document navigation so Playwright can intercept the callback too.
                callback = BASE + f"?state={state}&amp;code={code}"
                return route.fulfill(content_type="text/html",
                                     body=f'<meta http-equiv="refresh" content="0;url={callback}">')
        if auth_base and path.startswith(auth_base + "/"):
            if request.method == "OPTIONS":
                return route.fulfill(status=204, headers=AUTH_CORS)
            if request.method == "POST":
                body = request.post_data_json
                action = path[len(auth_base):]
                if action == "/auth/start":
                    exchanges.append((action, body))
                    authorize = f"https://github.com/login/oauth/authorize?state={state}"
                    return route.fulfill(json={"state": state, "authorize_url": authorize}, headers=AUTH_CORS)
                if action == "/auth/session":
                    exchanges.append((action, body))
                    return route.fulfill(json={"session": access_session, "login": "mock-feedback-user",
                                              "expires_at": int(datetime.now(timezone.utc).timestamp()) + 600},
                                         headers=AUTH_CORS)
                if action == "/issues" and request.all_headers().get("authorization") == f"Bearer {access_session}":
                    posts.append(body)
                    issue = {"number": 43 + len(posts), **body, "state": "open", "labels": [],
                             "created_at": datetime.now(timezone.utc).isoformat(), "user": {"login": "mock-feedback-user"}}
                    return route.fulfill(status=201, json=issue, headers=AUTH_CORS)
        failures.append((request.method, request.url))
        route.abort()

    with browser.new_context(viewport={"width": 390, "height": 844}, locale="zh-CN", is_mobile=True,
                             has_touch=True, service_workers="block") as context:
        context.route("**/*", intercept)
        page = context.new_page()
        page.on("pageerror", lambda error: failures.append(str(error)))
        page.goto(FEEDBACK_URL + "#compose")
        auth_base = page.evaluate("ISSUES_CONFIG.authApi")
        title = page.locator("#issue-title")
        body = page.locator("#issue-body")
        submit = page.locator("#submit-issue")
        feedback_title = "增加反馈处理状态"
        feedback_body = "**可以公开标记研发处理进度吗？**"
        title.fill(feedback_title)
        submit.click()
        assert body.evaluate("el => el.validity.valueMissing")
        assert not exchanges and not posts
        body.fill(feedback_body)
        submit.click()
        expect(page).to_have_url(FEEDBACK_URL + "#compose")
        expect(page.locator("#github-auth-status")).to_contain_text("mock-feedback-user")
        expect(page.locator("#community-heading")).to_have_text("留言板")
        expect(title).to_have_value(feedback_title)
        expect(body).to_have_value(feedback_body)
        assert [action for action, _ in exchanges] == ["/auth/start", "/auth/session"]
        assert exchanges[1][1]["code"] == code and exchanges[1][1]["state"] == state
        assert not posts, posts

        submit.click()
        expect(page.locator("#submit-status")).to_contain_text("留言已提交")
        assert posts == [{"title": "[平台反馈] " + feedback_title, "body": "<!-- nr:feedback -->\n\n" + feedback_body}]
        expect(page.locator(".issue-title")).to_have_text([feedback_title, "issue-43"])
        expect(title).to_have_value("")
        expect(body).to_have_value("")

        page.goto(BASE + "issues.html")
        expect(page.locator(".issue")).to_have_count(2)
        expect(page.locator(".issue-list")).not_to_contain_text(feedback_title)
        page.locator("#compose-shortcut").click()
        expect(page).to_have_url(BASE + "#/write")
        editor = page.locator(".ed-post")
        portal_title = editor.get_by_label("标题", exact=True)
        portal_body = editor.get_by_label("正文", exact=True)
        expect(portal_title).to_have_value("")
        expect(portal_body).to_have_value("")
        portal_title.fill("普通讨论")
        portal_body.fill("这是普通讨论的正文。")
        editor.get_by_role("button", name="发布帖子", exact=True).click()
        expect(page.get_by_role("link", name="查看 Issue #45", exact=True)).to_be_visible()
        assert posts[-1]["title"] == "普通讨论"
        assert posts[-1]["body"].endswith("这是普通讨论的正文。") and "nr:feedback" not in posts[-1]["body"]
        assert [action for action, _ in exchanges] == ["/auth/start", "/auth/session"]
        page.goto(FEEDBACK_URL)
        expect(page.locator(".issue-title")).to_have_text(["issue-43"])
    assert not failures, failures


def check_portal_submission(browser):
    """Publishing routes require GitHub OAuth before rendering the current editor."""
    base = "https://nr.config.klang.top/"
    game_url = base + "#/write?game=cyberpunk"
    direct_url = base + "#/write?" + urlencode({"game": "cyberpunk", "category": "软件讨论"})
    older_url = base + "issues.html?" + urlencode({"game": "赛博朋克 2077"}) + "#compose"
    fixture, _ = split_snapshot(snapshot())
    github_url = "https://github.com/login/oauth/authorize"
    code = "mock-portal-compose-code"
    session = "mock-portal-compose-session"
    exchanges = []
    posts = []
    failures = []
    held = {}
    current_state = ""

    def intercept(route):
        request = route.request
        path = request.url.partition("?")[0].partition("#")[0]
        if request.method == "GET":
            if serve_static(route, path, base):
                return
            if path == SNAPSHOT:
                return route.fulfill(json=fixture, headers=CORS)
            if path == AUTH_BASE + "/health":
                return route.fulfill(json={"configured": True, "postLikes": True}, headers=CORS)
            if path == github_url:
                assert request.url == f"{github_url}?state={current_state}"
                return route.fulfill(content_type="text/html; charset=utf-8", body=(
                    f'<a href="{base}?state={current_state}&amp;code={code}">确认授权</a>'
                    f'<a href="{base}?state={current_state}&amp;error=access_denied">拒绝授权</a>'))
        if path.startswith(AUTH_BASE + "/"):
            if request.method == "OPTIONS":
                return route.fulfill(status=204, headers=AUTH_CORS)
            action = path[len(AUTH_BASE):]
            if request.method == "POST":
                body = request.post_data_json
                if action in {"/auth/start", "/auth/session"}:
                    assert action not in held, held
                    exchanges.append((action, body))
                    held[action] = route
                    return
                if action == "/issues" and request.all_headers().get("authorization") == f"Bearer {session}":
                    posts.append(body)
                    return route.fulfill(status=201, json={"number": 46}, headers=AUTH_CORS)
        failures.append((request.method, request.url))
        route.abort()

    with browser.new_context(viewport={"width": 1280, "height": 844}, locale="zh-CN",
                             service_workers="block") as context:
        context.route("**/*", intercept)
        page = context.new_page()
        page.on("pageerror", lambda error: failures.append(str(error)))
        page.set_default_timeout(5000)
        editor = page.locator(".ed-post")
        title = editor.get_by_label("标题", exact=True)
        body = editor.get_by_label("正文", exact=True)
        relation = editor.get_by_label("关联游戏")
        login = page.get_by_role("button", name="登录 GitHub", exact=True)
        gate = page.get_by_role("heading", name="登录后发帖", exact=True)

        def open_github(trigger, target):
            nonlocal current_state
            with page.expect_request(AUTH_BASE + "/auth/start"):
                trigger()
            expect(page).to_have_url(target)
            expect(gate).to_be_visible()
            expect(login).to_be_disabled()
            expect(editor).to_have_count(0)
            current_state = f"mock-portal-state-{len(exchanges)}"
            authorize = f"{github_url}?state={current_state}"
            held.pop("/auth/start").fulfill(json={"state": current_state, "authorize_url": authorize},
                                            headers=AUTH_CORS)
            expect(page).to_have_url(authorize)

        def reject_github(target):
            attempts = list(exchanges)
            page.get_by_role("link", name="拒绝授权", exact=True).click()
            expect(page).to_have_url(target)
            expect(page.locator("#write-login-status")).to_contain_text("授权未完成")
            expect(login).to_be_enabled()
            expect(editor).to_have_count(0)
            assert exchanges == attempts, exchanges

        def approve_github(target):
            with page.expect_request(AUTH_BASE + "/auth/session"):
                page.get_by_role("link", name="确认授权", exact=True).click()
            expect(page).to_have_url(target)
            expect(gate).to_be_visible()
            expect(editor).to_have_count(0)
            callback_body = exchanges[-1][1]
            assert callback_body["state"] == current_state and callback_body["code"] == code
            verifier = callback_body["verifier"]
            assert re.fullmatch(r"[A-Za-z0-9_-]{43,128}", verifier)
            expected = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode("ascii")).digest()).rstrip(b"=").decode()
            assert exchanges[-2] == ("/auth/start", {"challenge": expected})
            held.pop("/auth/session").fulfill(json={"session": session, "login": "mock-portal-user",
                                                   "expires_at": int(datetime.now(timezone.utc).timestamp()) + 600},
                                               headers=AUTH_CORS)
            expect(editor).to_be_visible()

        page.goto(base + "issues.html")
        assert not exchanges and not posts
        open_github(page.locator("#compose-shortcut").click, base + "#/write")
        reject_github(base + "#/write")
        open_github(login.click, base + "#/write")
        reject_github(base + "#/write")

        page.evaluate("""([key, base]) => sessionStorage.setItem(key, JSON.stringify({
            base, session: "expired-session", login: "mock-user", expires_at: Date.now() / 1000 - 30
        }))""", [AUTH_KEY, AUTH_BASE])
        open_github(lambda: page.goto(older_url), game_url)
        reject_github(game_url)
        draft = {"title": "画质配置分享", "tags": "夜晚、锐化",
                 "body": "```optiscalernr\nsample-style-code\n```\n\n这是 **原样保留的正文**。"}
        page.evaluate("draft => localStorage.setItem('nr:editor:v1:post:public:new:cyberpunk', JSON.stringify(draft))", draft)
        open_github(lambda: page.goto(direct_url), direct_url)
        approve_github(direct_url)

        confirm = editor.get_by_role("button", name="发布帖子", exact=True)
        expect(confirm).to_be_visible()
        expect(title).to_have_value("画质配置分享")
        expect(body).to_have_value("这是 **原样保留的正文**。")
        expect(relation).to_have_value("cyberpunk")
        expect(editor.get_by_label("帖子分类")).to_have_value("软件讨论")
        expect(editor.get_by_label("标签", exact=True)).to_have_value("夜晚、锐化")
        expect(editor.get_by_label("风格码", exact=True)).to_have_value("sample-style-code")
        expected_exchanges = ["/auth/start"] * 4 + ["/auth/session"]
        assert [action for action, _ in exchanges] == expected_exchanges
        assert not posts

        confirm.click()
        expect(page.get_by_role("heading", name="帖子已发布", exact=True)).to_be_visible()
        link = page.get_by_role("link", name="查看 Issue #46", exact=True)
        expect(link).to_have_attribute("href", f"https://github.com/{REPO}/issues/46")
        assert len(posts) == 1 and posts[0]["title"] == "画质配置分享"
        posted = posts[0]["body"]
        assert posted.startswith("---\n") and re.search(r'game: "赛博朋克 2077"', posted)
        assert all(value in posted for value in ("软件讨论", "夜晚", "锐化", "optiscalernr", "sample-style-code"))
        assert posted.endswith("这是 **原样保留的正文**。")
        page.reload()
        expect(title).to_have_value("")
        expect(body).to_have_value("")
        expect(relation).to_have_value("cyberpunk")
        assert [action for action, _ in exchanges] == expected_exchanges
    assert not failures, failures


def check_post_likes(browser):
    fixture, details = split_snapshot(snapshot())
    topic_url = BASE + "#/topic/42"
    board_url = BASE + "issues.html"
    session = "mock-like-session"
    state = "mock-like-login"
    code = "mock-like-code"
    target = "mock-like-target"
    liked = False
    old_backend = False
    health_reads = []
    exchanges = []
    like_requests = []
    failures = []

    def intercept(route):
        nonlocal liked
        request = route.request
        path = request.url.partition("?")[0]
        if request.method == "GET":
            if serve_static(route, path):
                return
            if path == SNAPSHOT:
                return route.fulfill(json=fixture, headers=CORS)
            if request.url in details:
                return route.fulfill(json=details[request.url], headers=CORS)
            if path == AUTH_BASE + "/health":
                health_reads.append(path)
                health = {"configured": True}
                if not old_backend:
                    health["postLikes"] = True
                return route.fulfill(json=health, headers=CORS)
            if path == "https://github.com/login/oauth/authorize":
                callback = BASE + f"?state={state}&amp;code={code}"
                return route.fulfill(content_type="text/html",
                                     body=f'<meta http-equiv="refresh" content="0;url={callback}">')
            if path.startswith(RAW + "pangyuworld/nr-game-covers/") and request.resource_type == "image":
                return route.fulfill(path=ROOT / "logo.svg", headers=CORS)
        if path.startswith(AUTH_BASE + "/"):
            if request.method == "OPTIONS":
                return route.fulfill(status=204, headers=AUTH_CORS)
            if request.method == "POST":
                action = path[len(AUTH_BASE):]
                body = request.post_data_json
                if action == "/auth/start":
                    exchanges.append(action)
                    authorize = f"https://github.com/login/oauth/authorize?state={state}"
                    return route.fulfill(json={"state": state, "authorize_url": authorize}, headers=AUTH_CORS)
                if action == "/auth/session":
                    exchanges.append(action)
                    assert body["code"] == code and body["state"] == state
                    return route.fulfill(json={"session": session, "login": "mock-like-user",
                                               "expires_at": int(datetime.now(timezone.utc).timestamp()) + 600},
                                         headers=AUTH_CORS)
                if action == "/issues/42/like" and request.all_headers().get("authorization") == f"Bearer {session}":
                    like_requests.append(body)
                    if "liked" in body:
                        assert type(body["liked"]) is bool and body.get("target") == target
                        liked = body["liked"]
                    return route.fulfill(json={"count": 7 + int(liked), "liked": liked, "target": target},
                                         headers=AUTH_CORS)
        failures.append((request.method, request.url))
        route.abort()

    def check_button(button, expected):
        expect(button).to_have_attribute("aria-disabled", "false")
        expect(button).to_have_attribute("aria-pressed", str(expected).lower())
        expect(button).to_contain_text(str(7 + int(expected)))

    with browser.new_context(viewport={"width": 390, "height": 844}, locale="zh-CN", is_mobile=True,
                             has_touch=True, service_workers="block") as context:
        context.route("**/*", intercept)
        page = context.new_page()
        page.on("pageerror", lambda error: failures.append(str(error)))
        page.set_default_timeout(5000)
        page.goto(BASE + "#/forum")
        row = page.locator(".topic-row").filter(has_text="issue-42")
        expect(row.locator(".like-count")).to_have_text("7")
        assert not health_reads and not like_requests

        page.goto(topic_url)
        portal_button = page.locator("[data-post-like] .post-like-button")
        expect(portal_button).to_be_visible()
        check_button(portal_button, False)
        assert not like_requests and not exchanges

        portal_button.click()
        expect(page).to_have_url(board_url + "?like=42&from=portal")
        card = page.locator(".issue").filter(has_text="issue-42")
        standalone_button = card.locator(".post-like-button")
        expect(standalone_button).to_be_visible()
        assert not like_requests and not exchanges
        standalone_button.click()
        expect(page).to_have_url(topic_url)
        check_button(portal_button, False)
        assert exchanges == ["/auth/start", "/auth/session"]
        assert like_requests == [{}], like_requests

        portal_button.click()
        check_button(portal_button, True)
        page.goto(BASE + "#/forum")
        expect(row.locator(".like-count")).to_have_text("8")
        row.click()
        check_button(portal_button, True)
        assert like_requests == [{}, {"liked": True, "target": target}], like_requests
        portal_button.click()
        check_button(portal_button, False)
        assert like_requests[-1] == {"liked": False, "target": target}

        previous_reads = len(health_reads)
        page.goto(board_url)
        like_count = card.locator(".issue-likes")
        expect(like_count).to_have_text("7 个赞")
        assert len(health_reads) == previous_reads and len(like_requests) == 3
        card.locator("summary").click()
        check_button(standalone_button, False)
        assert len(like_requests) == 4 and like_requests[-1] == {}
        standalone_button.click()
        check_button(standalone_button, True)
        expect(like_count).to_have_text("8 个赞")
        standalone_button.click()
        check_button(standalone_button, False)
        expect(like_count).to_have_text("7 个赞")
        assert like_requests[-2:] == [{"liked": True, "target": target}, {"liked": False, "target": target}]

        previous_reads = len(health_reads)
        page.goto(FEEDBACK_URL + "&like=43")
        feedback = page.locator(".issue").filter(has_text="issue-43")
        feedback.locator("summary").click()
        expect(feedback.locator(".issue-body strong")).to_have_text("feedback-body")
        expect(feedback.locator(".issue-likes, .post-like-button")).to_have_count(0)
        assert len(health_reads) == previous_reads and len(like_requests) == 6

        old_backend = True
        with page.expect_response(AUTH_BASE + "/health"):
            page.goto(topic_url)
        expect(page.locator(".article .markdown-body strong")).to_have_text("issue-body")
        expect(portal_button).to_be_hidden()
        assert len(like_requests) == 6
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
                check_feedback_submission(browser)
                print(f"PASS {engine} 390px: feedback OAuth and submission")
                check_portal_submission(browser)
                print(f"PASS {engine} 1280px: portal editor OAuth and submission")
                check_post_likes(browser)
                print(f"PASS {engine} 390px: post likes and API request boundaries")
            finally:
                browser.close()
