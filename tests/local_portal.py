"""Run with python3 -B tests/local_portal.py [chromium webkit]."""

from contextlib import contextmanager
from http.server import ThreadingHTTPServer
from pathlib import Path
import re
import sys
from tempfile import TemporaryDirectory
from threading import Thread

from playwright.sync_api import expect, sync_playwright


sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from preview import PortalHandler


class StaticHandler(PortalHandler):
    def log_message(self, *args):
        pass


@contextmanager
def local_server(handler=StaticHandler):
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}/"
        finally:
            server.shutdown()
            thread.join()


@contextmanager
def isolated_page(browser, base, width):
    mobile = width < 768
    context = browser.new_context(
        viewport={"width": width, "height": 844},
        is_mobile=mobile, has_touch=mobile, service_workers="block", locale="zh-CN",
    )
    failures = []

    def intercept(route):
        request = route.request
        if request.url.startswith(base) and request.method in ("GET", "HEAD"):
            route.continue_()
        else:
            failures.append(f"Unexpected request: {request.method} {request.url}")
            route.abort()

    def reject_socket(socket):
        failures.append(f"Unexpected socket: {socket.url}")
        socket.close()

    context.route("**/*", intercept)
    context.route_web_socket("**/*", reject_socket)
    context.on("response", lambda r: failures.append(f"{r.status} {r.url}") if r.status >= 400 else None)
    page = context.new_page()
    page.set_default_timeout(5000)
    page.on("pageerror", lambda error: failures.append(str(error)))
    page.on("console", lambda msg: failures.append(msg.text) if msg.type == "error" else None)
    try:
        yield page
    finally:
        context.close()
    assert not failures, failures


def check_width(page):
    width, scroll = page.evaluate(
        "() => [document.documentElement.clientWidth, document.documentElement.scrollWidth]"
    )
    assert width == page.viewport_size["width"] and scroll == width, (page.url, width, scroll)


def check_cover(image, base, game_id=None):
    # Bring lazy covers into view before checking the actual decoded resource.
    image.scroll_into_view_if_needed()
    url, width, height = image.evaluate("""async img => {
        await img.decode().catch(() => { throw new Error("Cannot decode " + img.src) })
        return [img.currentSrc, img.naturalWidth, img.naturalHeight]
    }""")
    prefix = re.escape(base + "assets/game-covers/")
    name = re.escape(game_id) if game_id else r"[a-z0-9-]+"
    assert re.fullmatch(prefix + name + r"\.(?:jpg|jpeg|png|webp|avif|svg)\?v=[0-9a-f]{40}", url), (game_id, url)
    assert width > 0 and height > 0, (url, width, height)


def check_cover_cache(engine):
    # Count at the server, without request interception. Use a fresh disk profile
    # so that WebKit can share the HTTP cache between two separate tabs.
    requests = []

    class CountCovers(StaticHandler):
        def do_GET(self):
            if self.path.startswith("/assets/game-covers/"):
                requests.append(self.path)
            super().do_GET()

    with local_server(CountCovers) as base, TemporaryDirectory() as profile, \
            engine.launch_persistent_context(profile) as context:
        for visit in range(2):
            page = context.new_page()
            page.goto(base + "#/games")
            images = page.locator(".game-card img")
            expect(images).to_have_count(12)
            for image in images.all():
                check_cover(image, base)
            assert len(requests) == len(set(requests)) == 12, (visit, len(requests), len(set(requests)))
            page.close()
        path = requests[0]
        assert "immutable" in context.request.head(base.rstrip("/") + path).headers["cache-control"]
        for url in ["", "views.js", "assets/game-covers/missing.jpg?v=" + "a" * 40]:
            assert context.request.head(base + url).headers["cache-control"] == "no-store"


def check_home(page, base):
    page.goto(base + "#/home")
    expect(page).to_have_title(re.compile("画质折腾局"))
    expect(page.locator("#header")).to_contain_text("画质折腾局", use_inner_text=True)
    expect(page.get_by_role("heading", name="最新讨论")).to_be_visible()
    expect(page.locator(".picks h2")).to_have_text("大神特调")
    expect(page.get_by_role("link", name="大神特调", exact=True)).to_have_attribute("href", "#/configs")
    expect(page.locator('#content a[href="#/config/NR-2077"]:visible').first).to_be_visible()
    expect(page.locator('#content a[href="#/topic/101"]:visible').first).to_be_visible()
    for row in page.locator(".picks .row:visible").all():
        check_cover(row.locator(".cover img"), base)
    check_width(page)
    if page.viewport_size["width"] >= 768:
        nav = page.get_by_role("navigation", name="主导航")
        expect(nav.get_by_role("link")).to_have_count(6)
        slider = page.get_by_role("slider", name="滑动对比调色效果")
        slider.press("ArrowRight")
        expect(slider).to_have_value("69")
        expect(page.locator(".scenery")).to_have_css("--split", "69%")
    else:
        first = page.locator(".picks .row").first
        assert first.locator(".cover").bounding_box()["width"] >= first.bounding_box()["width"] - 1
        nav = page.get_by_role("navigation", name="底部导航")
        expect(nav.get_by_role("link")).to_have_count(5)
        for name, route in [("游戏库", "games"), ("讨论", "forum"), ("更多", "more"), ("首页", "home")]:
            nav.get_by_role("link", name=name, exact=True).tap()
            expect(page).to_have_url(base + "#/" + route)
            expect(nav.locator('[aria-current="page"]')).to_have_text(name)
            check_width(page)


def check_images_reserved(page):
    button = page.get_by_role("button", name="图片上传暂未开放")
    expect(button).to_be_visible()
    expect(button).to_be_disabled()
    expect(page.locator('input[type="file"]')).to_have_count(0)


def check_mobile_layout(page, base):
    dock = page.get_by_role("navigation", name="底部导航")
    tabs = page.get_by_role("navigation", name="主导航")
    dock.get_by_role("link", name="更多").tap()
    compact = page.get_by_role("button", name="紧凑论坛")
    compact.tap()
    page.reload()
    expect(compact).to_have_attribute("aria-pressed", "true")
    expect(dock).to_be_hidden()
    expect(tabs.get_by_role("link")).to_have_count(6)
    expect(tabs.get_by_role("link", name="大神特调", exact=True)).to_be_visible()
    tabs.get_by_role("link", name="首页", exact=True).tap()
    expect(page).to_have_url(base + "#/home")
    expect(page.locator(".compact-intro")).to_be_visible()
    check_width(page)
    page.locator('a[href="#/me"]:visible').tap()
    page.get_by_role("button", name="单手门户").tap()
    page.reload()
    page.get_by_role("link", name="返回首页").tap()
    expect(dock).to_be_visible()
    expect(tabs).to_be_hidden()
    dock.get_by_role("link", name="首页", exact=True).tap()


def check_copy_code(page, expected):
    """Verify the exact text sent to the Clipboard API without writing to the OS."""
    page.evaluate("""Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: async text => { window.copied = text } }, configurable: true
    })""")
    page.get_by_role("button", name="复制风格码").click()
    assert page.evaluate("window.copied") == expected


def check_search(page, base):
    page.goto(base + "#/search")
    field = page.get_by_role("searchbox")
    field.fill("未收录的游戏 XYZ987")
    results = page.locator("#results")
    expect(results.get_by_text("没有匹配的内容", exact=False)).to_be_visible()
    expect(results.get_by_role("link")).to_have_count(0)
    field.fill("原生 DLSS 5")
    expect(results.locator(".game-card")).to_have_count(4)
    field.fill("大神特调")
    expect(results.get_by_role("heading", name="大神特调", exact=True)).to_be_visible()
    expect(results.locator(".config-row")).to_have_count(3)
    field.fill("黑猴")
    expect(results.locator('a[href="#/game/wukong"]')).to_be_visible()
    field.fill("nr-2077")
    expect(results.locator(".config-row")).to_have_count(1)
    results.locator('a[href="#/config/NR-2077"]').click()
    expect(page.get_by_role("heading", name="夜景通透")).to_be_visible()
    expect(page.locator(".byline .badge")).to_have_text("大神特调")
    page.get_by_role("button", name="原图", exact=True).click()
    expect(page.get_by_role("slider")).to_have_value("100")
    page.get_by_role("button", name="调色后", exact=True).click()
    expect(page.get_by_role("slider")).to_have_value("0")
    page.get_by_role("button", name="放大画面").click()
    panel = page.get_by_role("dialog")
    expect(panel.get_by_role("slider")).to_have_value("0")
    panel.get_by_role("button", name="关闭").click()
    if page.viewport_size["width"] < 768:
        page.get_by_role("button", name="查看风格码").click()
    check_copy_code(page, page.locator(".code-block code:visible").inner_text())
    page.evaluate("Object.defineProperty(navigator, 'clipboard', {value: null})")
    page.get_by_role("button", name="复制链接").click()
    expect(panel.get_by_label("待复制内容")).to_have_value(page.url)
    page.keyboard.press("Escape")
    page.get_by_role("button", name="电脑上用").click()
    expect(panel.get_by_text("NR-2077", exact=True)).to_be_visible()
    panel.get_by_role("link", name="试试按编号查找").click()
    expect(field).to_have_value("NR-2077")
    expect(results.locator('a[href="#/config/NR-2077"]')).to_be_visible()
    check_width(page)


def saved_topic_body(page):
    topic = page.evaluate("""() => JSON.parse(localStorage.getItem('nr.local.v1')).topics
        .find(item => item.id === location.hash.split('/').pop())""")
    assert "code" not in topic
    return topic["body"]


def check_publication(page, base):
    game_url = base + "#/game/cyberpunk"
    page.goto(game_url)
    page.locator('a[href*="write?game=cyberpunk"]:visible').first.click()
    editor = page.locator(".ed-post")
    expect(editor.get_by_label("关联游戏")).to_have_value("cyberpunk")
    check_images_reserved(page)
    check_width(page)
    title = "本地验收 · 雨夜的霓虹倒影"
    body = ("对比**同一机位**的两套调色\n\n"
            "| 标题 | 列 |\n| :----: | ---: |\n| 内容 | 1 |\n\n"
            "```ini\nExposure=2\n```\n\n"
            "![仅显示描述文字](https://example.invalid/test.png) <img src='ignored'>")
    editor.get_by_label("标题", exact=True).fill(title)
    editor.get_by_label("正文", exact=True).fill(body)
    editor.get_by_label("标签", exact=True).fill("长" * 50 + "、夜晚、夜晚")
    assert all(item.bounding_box()["height"] >= 44 for item in editor.locator("select").all())
    # The optional code is independent of the post category and ordinary fenced examples.
    category = editor.get_by_label("帖子分类")
    category.select_option("问题求助")
    style = editor.locator("details.ed-style-code")
    field = editor.get_by_label("风格码", exact=True)
    expect(style).to_have_js_property("open", False)
    style.locator("summary").click()
    code = "NR-DEMO-" + "A" * 180 + "\nX+/=&<test>"
    field.fill(code)
    category.select_option("软件讨论")
    expect(field).to_have_value(code)
    draft = page.evaluate("""() => JSON.parse(localStorage.getItem('nr:editor:v1:post:new:cyberpunk'))""")
    assert "code" not in draft and f"```optiscalernr\n{code}\n```" in draft["body"]
    page.reload()
    expect(editor.get_by_label("标题", exact=True)).to_have_value(title)
    expect(editor.get_by_label("正文", exact=True)).to_have_value(body)
    expect(category).to_have_value("软件讨论")
    expect(field).to_be_visible()
    expect(field).to_have_value(code)
    editor.get_by_role("button", name="预览").click()
    expect(editor.locator(".markdown-body strong").filter(has_text="同一机位")).to_have_count(1)
    expect(editor.locator(".ed-preview .code-block")).to_have_count(1)
    check_copy_code(page, code)
    expect(editor.locator(".ed-preview td").last).to_have_css("text-align", "right")
    expect(editor.locator(".ed-preview img")).to_have_count(0)
    expect(editor.locator(".ed-preview .setup-card")).to_have_count(0)
    check_width(page)
    editor.get_by_role("button", name="编辑", exact=True).click()
    editor.get_by_label("标题", exact=True).press("Enter")
    expect(editor.get_by_role("button", name="模拟登录后发布帖子")).to_be_visible()
    editor.get_by_role("button", name="模拟登录后发布帖子").click()
    expect(editor.get_by_label("标题", exact=True)).to_have_value(title)
    expect(editor.get_by_label("正文", exact=True)).to_have_value(body)
    check_images_reserved(page)
    editor.get_by_label("标签", exact=True).press("Enter")
    editor.get_by_role("button", name="确认发布帖子").click()
    expect(page).to_have_url(re.compile(r"#/topic/\d+$"))
    topic_url = page.url
    expect(page.get_by_role("heading", name=title)).to_be_visible()
    check_width(page)
    page.reload()
    expect(page.get_by_role("heading", name=title)).to_be_visible()
    markdown = saved_topic_body(page)
    assert markdown == draft["body"]
    assert body in markdown and markdown.count("```optiscalernr") == 1
    assert f"```optiscalernr\n{code}\n```" in markdown
    assert page.locator(".article .code-block code").text_content() == code
    expect(page.locator(".article code.language-ini")).to_have_text("Exposure=2")
    check_copy_code(page, code)
    expect(page.locator(".article .markdown-body strong").filter(has_text="同一机位")).to_have_count(1)
    expect(page.locator(".article img")).to_have_count(0)
    expect(page.locator(".article .setup-card")).to_have_count(0)
    expect(page.locator(".identifiers .sub-link")).to_have_count(2)
    page.locator('button[data-action="comment"]:visible').first.click()
    comment = page.locator(".ed-comment")
    expect(comment.locator(".ed-setup, .ed-style-code")).to_have_count(0)
    check_images_reserved(page)
    reply = "本地验收回复 · 高光层次清楚"
    comment.get_by_label("评论内容").fill(reply)
    comment.get_by_role("button", name="发布评论", exact=True).click()
    expect(page.get_by_text(reply, exact=True)).to_be_visible()
    page.reload()
    expect(page.get_by_text(reply, exact=True)).to_be_visible()
    page.goto(game_url)
    link = page.get_by_role("link").filter(has_text=title)
    expect(link).to_have_count(1)
    link.click()
    expect(page).to_have_url(topic_url)
    expect(page.get_by_text(reply, exact=True)).to_be_visible()
    page.get_by_role("link", name="编辑帖子").click()
    expect(editor.get_by_label("正文", exact=True)).to_have_value(body)
    expect(editor.get_by_label("关联游戏")).to_have_value("cyberpunk")
    expect(field).to_be_visible()
    expect(field).to_have_value(code)
    editor.get_by_label("标题", exact=True).fill(title + "（更新）")
    editor.get_by_role("button", name="保存修改").click()
    expect(page).to_have_url(topic_url)
    page.reload()
    expect(page.get_by_role("heading", name=title + "（更新）")).to_be_visible()
    expect(page.get_by_text(reply, exact=True)).to_be_visible()
    assert saved_topic_body(page) == markdown
    page.goto(game_url)
    expect(link).to_have_count(1)
    page.goto(base + "#/forum")
    check_width(page)


def check_setup(page, base):
    """Optional hardware and version fields survive the draft, login and editing."""
    page.goto(base + "#/topic/108")
    expect(page.locator(".article h1")).to_be_visible()
    expect(page.locator(".article .setup-card")).to_have_count(0)
    page.goto(base + "#/write")
    title = "本地验收 · 自定义设备的画面表现"
    values = {
        "gpu": "Arc-Z999-" + "W" * 28,
        "softwareVersion": "2.4.1-preview.9",
        "cpu": "Ryzen 7 9800X3D",
        "memory": "48 GB DDR5",
        "resolution": "3456×1944",
        "gameVersion": "2.21",
        "driver": "32.0.101.9876",
        "os": "定制系统 <b>24</b>",
    }
    editor = page.locator(".ed-post")
    setup = editor.locator("details.ed-setup")
    preview = editor.locator(".ed-preview .setup-card")
    article = page.locator(".article .setup-card")

    def open_setup():
        if not setup.evaluate("el => el.open"):
            setup.locator("summary").click()

    def field(name):
        return setup.locator(f'[name="{name}"]')

    def check_fields(expected):
        for name, value in expected.items():
            expect(field(name)).to_have_value(value)

    def check_card(card):
        expect(card).to_be_visible()
        expect(card.locator(".setup-tag")).to_have_count(len(values))
        for value in values.values():
            expect(card).to_contain_text(value)
        assert card.evaluate("el => el.scrollWidth <= el.clientWidth + 1")
        check_width(page)

    editor.get_by_label("标题", exact=True).fill(title)
    game = editor.get_by_label("关联游戏")
    game.select_option("cyberpunk")
    editor.get_by_label("帖子分类").select_option("风格码分享")
    editor.locator("details.ed-style-code summary").click()
    editor.get_by_label("风格码", exact=True).fill("NR-DEMO-SETUP-01")
    editor.get_by_label("正文", exact=True).fill("移动镜头时远景闪烁，如何调节？")
    editor.get_by_label("标签", exact=True).fill("远景、闪烁")
    open_setup()
    field("gpu").fill(values["gpu"])
    editor.get_by_role("button", name="预览").click()
    expect(preview.locator(".setup-tag")).to_have_count(1)
    expect(preview.locator(".setup-tag")).to_contain_text(values["gpu"])
    editor.get_by_role("button", name="编辑", exact=True).click()
    for name, value in values.items():
        if name != "gpu":
            field(name).fill(value)
    check_width(page)
    page.reload()
    open_setup()
    check_fields(values)
    editor.get_by_role("button", name="预览").click()
    check_card(preview)
    editor.get_by_role("button", name="编辑", exact=True).click()
    editor.get_by_role("button", name="模拟登录后发布帖子").click()
    editor.get_by_role("button", name="确认发布帖子").click()
    expect(page).to_have_url(re.compile(r"#/topic/\d+$"))
    topic_url = page.url
    page.reload()
    check_card(article)
    expect(page.locator(".identifiers .sub-link")).to_have_text(["#远景", "#闪烁"])

    row = page.locator(".topic-row").filter(has_text=title)
    article.get_by_role("link").filter(has_text=values["gpu"]).click()
    expect(page).to_have_url(re.compile(r"#/forum\?tag="))
    expect(page.locator("#results .topic-row")).to_have_count(1)
    expect(row).to_be_visible()
    check_width(page)
    page.goto(base + "#/home")
    expect(row).to_be_visible()
    expect(row.locator(".setup-summary")).to_have_count(0)
    page.goto(base + "#/forum")
    search = page.get_by_role("searchbox")
    for query in ("arc-z999", values["softwareVersion"]):
        search.fill(query)
        expect(page.locator("#results .topic-row")).to_have_count(1)
        expect(row.locator(".setup-summary")).to_be_visible()
        expect(row.locator(".setup-summary")).to_contain_text(values["gpu"])
        expect(row.locator(".setup-summary")).to_contain_text(values["softwareVersion"])
        check_width(page)
    row.click()
    expect(page).to_have_url(topic_url)
    page.get_by_role("link", name="编辑帖子").click()
    editor.get_by_label("风格码", exact=True).fill("")
    open_setup()
    for name, value in values.items():
        expect(field(name)).to_have_value(value)
        field(name).fill("")
    editor.get_by_role("button", name="预览").click()
    expect(preview).to_have_count(0)
    editor.get_by_role("button", name="保存修改").click()
    expect(page).to_have_url(topic_url)
    page.reload()
    expect(page.get_by_role("heading", name=title)).to_be_visible()
    expect(article).to_have_count(0)
    expect(page.locator(".article .code-block")).to_have_count(0)
    assert saved_topic_body(page) == "移动镜头时远景闪烁，如何调节？"
    expect(page.locator(".identifiers .sub-link")).to_have_text(["#远景", "#闪烁"])
    page.goto(base + "#/forum")
    expect(row).to_be_visible()
    expect(row.locator(".setup-summary")).to_have_count(0)
    search.fill("arc-z999")
    expect(page.locator("#results .topic-row")).to_have_count(0)

    # Editing the published post must not replace the remembered setup.
    page.goto(base + "#/write?game=cyberpunk")
    check_fields(values)
    page.reload()
    check_fields(values)
    for label in ("标题", "正文", "标签", "风格码"):
        expect(editor.get_by_label(label, exact=True)).to_have_value("")
    game.select_option("wukong")
    check_fields({**values, "gameVersion": ""})

    # Explicit blanks and custom draft values take precedence over defaults.
    open_setup()
    field("gpu").fill("")
    field("memory").fill("96 GB")
    page.reload()
    expect(game).to_have_value("wukong")
    check_fields({**values, "gameVersion": "", "gpu": "", "memory": "96 GB"})
    page.goto(base + "#/write")
    expect(game).to_have_value("")
    check_fields({**values, "gameVersion": ""})
    expect(setup.locator("summary")).to_contain_text("已带入 7 项")
    open_setup()
    game.select_option("cyberpunk")
    check_fields(values)

    # Omitting the setup from one post should survive a reload and leave defaults intact.
    omit = editor.get_by_role("checkbox", name="本帖不附带配置")
    omit.check()
    page.reload()
    open_setup()
    expect(omit).to_be_checked()
    expect(field("gpu")).to_be_hidden()
    editor.get_by_label("标题", exact=True).fill("本地验收 · 普通讨论")
    editor.get_by_label("正文", exact=True).fill("这次不需要展示配置。")
    editor.get_by_role("button", name="预览").click()
    expect(preview).to_have_count(0)
    editor.get_by_role("button", name="发布帖子", exact=True).click()
    expect(page).to_have_url(re.compile(r"#/topic/\d+$"))
    expect(article).to_have_count(0)
    page.goto(base + "#/write")
    game.select_option("cyberpunk")
    check_fields(values)
    open_setup()
    expect(omit).not_to_be_checked()

    # Publishing changes common values for all games but keeps each version independent.
    game.select_option("wukong")
    field("gameVersion").fill("1.8")
    field("memory").fill("64 GB")
    editor.get_by_label("标题", exact=True).fill("本地验收 · 更新硬件")
    editor.get_by_label("正文", exact=True).fill("更新后的配置。")
    editor.get_by_role("button", name="发布帖子", exact=True).click()
    expect(article).to_contain_text("64 GB")
    page.goto(base + "#/write")
    page.reload()
    game.select_option("wukong")
    check_fields({**values, "gameVersion": "1.8", "memory": "64 GB"})
    game.select_option("cyberpunk")
    check_fields({**values, "memory": "64 GB"})
    check_width(page)


def check_discussion(page, base, route):
    """Confirm a reply belongs to the same comment after re-entering from home."""
    page.goto(base + "#/" + route)
    rows = page.locator("#comments .comment")
    expect(page.locator("#comments")).to_be_visible()
    original_count = rows.count()
    comment_text = f"同一套设置在室内表现如何？{route}"
    reply_text = f"已复现，室内的层次更清楚了。{route}"
    write = page.locator('button[data-action="comment"]:visible').first
    editor = page.locator(".ed-comment")
    write.click()
    field = editor.get_by_label("评论内容")
    field.fill(comment_text)
    if page.viewport_size["width"] < 768 and route.startswith("guide/"):
        page.go_back()
    else:
        editor.get_by_role("button", name="收起").click()
    expect(editor).to_have_count(0)
    expect(page).to_have_url(base + "#/" + route)
    write.click()
    expect(field).to_have_value(comment_text)
    editor.get_by_role("button", name="发布评论", exact=True).click()
    expect(rows).to_have_count(original_count + 1)
    parent = rows.filter(has_text=comment_text)
    parent.get_by_role("button", name="回复 本地玩家").click()
    check_images_reserved(page)
    field.fill(reply_text)
    editor.get_by_role("button", name="发布回复", exact=True).click()
    expect(rows).to_have_count(original_count + 2)
    check_width(page)
    page.goto(base + "#/home")
    if route.startswith("guide/") and page.viewport_size["width"] < 768:
        page.get_by_role("link", name="软件教程", exact=True).click()
    page.locator(f'#content a[href="#/{route}"]:visible').first.click()
    expect(rows).to_have_count(original_count + 2)
    expect(parent).to_have_count(1)
    quote = rows.filter(has_text=reply_text).get_by_role("button", name="回复 @本地玩家")
    expect(quote).to_be_visible()
    assert parent.get_attribute("id") == "c-" + quote.get_attribute("data-id")
    quote.click()
    expect(parent).to_be_in_viewport()


def check_navigation(page, base):
    page.goto(base + "#/forum")
    chip = page.get_by_role("button", name="风格码分享", exact=True)
    chip.press("Enter")
    expect(chip).to_be_focused()
    expect(chip).to_have_attribute("aria-pressed", "true")
    filtered = page.url
    page.locator(".topic-row").first.click()
    page.go_back()
    expect(page).to_have_url(filtered)
    expect(chip).to_have_attribute("aria-pressed", "true")
    page.get_by_role("button", name="全部", exact=True).click()
    page.get_by_role("button", name="加载更多").click()
    expect(page.locator(".topic-row")).to_have_count(10)
    page.get_by_label("主题状态").select_option("solved")
    expect(page.locator(".topic-row").first).to_contain_text("已解决")
    page.goto(base + "#/guide/import")
    chapter = page.locator("#chapter-1")
    chapter.locator("summary").click()
    was_open = chapter.evaluate("el => el.open")
    page.locator('.guide-pages a[href="#/games"]').click()
    page.go_back()
    expect(chapter).to_have_js_property("open", was_open)
    page.goto(base + "#/links")
    for link in page.locator("#content a").all():
        assert link.get_attribute("href").startswith("#/")
    page.goto(base + "#/topic/missing")
    expect(page.get_by_role("heading", name="找不到这篇内容")).to_be_visible()


def check_game_library(page, base):
    """Exercise catalog pagination, whole-library search, local records and posting."""
    library = base + "#/games"
    page.goto(library)
    cards = page.locator(".game-card")
    pager = page.locator("nav.game-pagination")
    current = pager.locator('[aria-current="page"]')
    search = page.get_by_role("searchbox")
    submit = page.locator(".library-search").get_by_role("button", name="搜索", exact=True)
    expect(submit).to_be_visible()
    expect(page.get_by_role("button", name="加载更多")).to_have_count(0)
    expect(page.locator("#content").locator(
        'select, [data-action="group"], [data-filter]:not([data-filter="q"])'
    )).to_have_count(0)
    expect(page.locator("#content")).not_to_contain_text("筛选")

    def game_ids(total):
        expect(cards).to_have_count(total)
        ids = cards.evaluate_all("cards => cards.map(a => a.hash.split('/').pop())")
        assert len(set(ids)) == total, ids
        return set(ids)

    # Check each visible page independently, including every cover and badge.
    pages = []
    badges = {}
    for number in range(1, 4):
        if number > 1:
            pager.locator("a").filter(has_text="下一页").click()
            expect(page).to_have_url(library + f"?page={number}")
        else:
            expect(pager.locator("button").filter(has_text="上一页")).to_be_disabled()
        expect(current).to_have_text(str(number))
        pages.append(game_ids(12))
        expect(cards.get_by_text("通用参考", exact=True)).to_have_count(0)
        expect(cards.locator(".game-badges:empty")).to_have_count(0)
        for card in cards.all():
            game_id = card.get_attribute("href").split("/")[-1]
            check_cover(card.locator(".cover img"), base, game_id)
            for label in card.locator(".game-badges .badge").all_text_contents():
                badges.setdefault(label, set()).add(game_id)
        check_width(page)
    expect(pager.locator("button").filter(has_text="下一页")).to_be_disabled()
    games = set.union(*pages)
    assert len(games) == 36
    tailored = {"wuwa", "nte", "cyberpunk", "fh6", "wwm", "fallendoll", "witcher3", "pbz", "silver-palace"}
    assert len(badges["DLSS 5 已公布"]) == 14
    native = {"wwm", "hogwarts", "nba2k27", "war-thunder"}
    remix = {"portal-rtx", "hl2-rtx"}
    for label, expected in [("大神特调", tailored), ("原生DLSS5", native), ("DLSS5 Remix", remix)]:
        assert badges[label] == expected

    pager.locator("a").filter(has_text="上一页").click()
    expect(page).to_have_url(library + "?page=2")
    page.reload()
    assert game_ids(12) == pages[1]
    cards.first.click()
    expect(page.locator(".game-title")).to_be_visible()
    page.go_back()
    expect(page).to_have_url(library + "?page=2")
    assert game_ids(12) == pages[1]
    pager.get_by_text("1", exact=True).click()
    expect(page).to_have_url(library)
    assert game_ids(12) == pages[0]
    page.get_by_role("button", name="收录说明").click()
    dialog = page.get_by_role("dialog")
    expect(dialog).to_contain_text("RedOtter")
    dialog.get_by_role("button", name="关闭").click()
    # Ignore retired filters in old bookmarks and drop them from page links.
    page.goto(library + "?group=special&dlss=native&count=36&genre=武侠动作&installed=yes&source=Steam")
    expect(page.locator('[data-action="clear"]')).to_have_count(0)
    assert game_ids(12) == pages[0]
    pager.get_by_text("3", exact=True).click()
    expect(page).to_have_url(library + "?page=3")
    assert game_ids(12) == pages[2]

    # Search all pages, not just the currently displayed dozen.
    page.goto(library)
    search.fill("RDR2")
    submit.click()
    expect(pager).to_have_count(0)
    assert game_ids(1) == {"rdr2"}
    search.fill("大表哥2 草甸")
    assert game_ids(1) == {"rdr2"}
    search.fill("does-not-exist-9876")
    expect(cards).to_have_count(0)
    expect(pager).to_have_count(0)
    expect(page.locator("#content")).not_to_contain_text("筛选")
    search.fill("")
    expect(page).to_have_url(library)
    pager.get_by_text("3", exact=True).click()
    search.fill("动作冒险")
    expect(current).to_have_text("1")
    first_action_page = game_ids(12)
    pager.locator("a").filter(has_text="下一页").click()
    expect(search).to_have_value("动作冒险")
    assert game_ids(2).isdisjoint(first_action_page)
    search.fill("Hogwarts Legacy")
    search.press("Enter")
    assert game_ids(1) == {"hogwarts"}
    expect(pager).to_have_count(0)
    page.goto(library)
    assert game_ids(12) == pages[0]
    for game, edition in (("portal-rtx", "Portal with RTX"), ("hl2-rtx", "Half-Life 2 RTX Demo")):
        page.locator(f'.game-card[href="#/game/{game}"]').click()
        expect(page.locator(".game-title .game-badges .badge")).to_have_text(["DLSS5 Remix"])
        expect(page.locator(".support-line")).to_contain_text("仅限 " + edition)
        check_cover(page.locator(".game-title .cover img"), base, game)
        check_width(page)
        page.go_back()
        expect(page).to_have_url(library)
    expect(page.locator('.game-card[href="#/game/cyberpunk"] .badge')).to_have_text(["大神特调"])
    page.locator('.game-card[href="#/game/wukong"]').click()
    expect(page.locator(".game-title")).to_be_visible()
    expect(page.locator(".game-badges, .support-line")).to_have_count(0)
    page.go_back()
    expect(page).to_have_url(library)
    for query, game_id in [("地平线6", "fh6"), ("霍格沃茨之遗", "hogwarts"), ("燕云十六声", "wwm")]:
        search.fill(query)
        assert game_ids(1) == {game_id}
    cards.click()
    game_url = base + "#/game/wwm"
    expect(page).to_have_url(game_url)
    expect(page.locator(".game-title .game-badges")).to_contain_text("原生DLSS5")
    expect(page.locator(".support-line strong")).to_have_text("原生DLSS5")
    record = page.locator('button[data-action="record"]:visible').first
    record.click()
    source = dialog.locator('select[name="source"]')
    installed = dialog.locator('select[name="installed"]')
    source.select_option("Steam")
    installed.select_option("yes")
    check_width(page)
    dialog.get_by_role("button", name="保存").click()
    expect(dialog).to_be_hidden()
    page.reload()
    record.click()
    expect(source).to_have_value("Steam")
    expect(installed).to_have_value("yes")
    page.keyboard.press("Escape")
    expect(dialog).to_be_hidden()

    page.locator('a[href*="write?game=wwm"]:visible').first.click()
    editor = page.locator(".ed-post")
    game = editor.locator('select[name="game"]')
    expect(game).to_have_value("wwm")
    options = game.evaluate("el => Array.from(el.options, o => o.value).filter(Boolean)")
    assert len(options) == len(games) and set(options) == games
    title = "本地验收 · 江南屋檐的光影"
    editor.get_by_label("标题", exact=True).fill(title)
    editor.get_by_label("正文", exact=True).fill("在同一机位对比瓦片上的高光。")
    editor.get_by_role("button", name="模拟登录后发布帖子").click()
    editor.get_by_role("button", name="确认发布帖子").click()
    expect(page).to_have_url(re.compile(r"#/topic/\d+$"))
    topic_url = page.url
    page.locator('.article a[href="#/game/wwm"]').click()
    expect(page).to_have_url(game_url)
    topic = page.locator(".topic-row").filter(has_text=title)
    expect(topic).to_be_visible()
    page.locator('a[href="#/forum?game=wwm"]:visible').first.click()
    expect(page.locator('select[data-filter="game"]')).to_have_value("wwm")
    topic.click()
    expect(page).to_have_url(topic_url)
    page.reload()
    expect(page.get_by_role("heading", name=title)).to_be_visible()

    # Local records still appear on cards without restricting the library.
    page.goto(library + "?installed=no&source=Epic")
    assert game_ids(12) == pages[0]
    status = page.locator('.game-card[href="#/game/wwm"] .meta')
    expect(status).to_contain_text("Steam")
    expect(status).to_contain_text("已安装")
    page.goto(game_url)
    record.click()
    source.select_option("")
    installed.select_option("")
    dialog.get_by_role("button", name="保存").click()
    page.reload()
    expect(record).to_have_text("标记本机状态")
    expect(page.locator(".topic-row").filter(has_text=title)).to_be_visible()
    check_width(page)


def main():
    with local_server() as base, sync_playwright() as runtime:
        for engine in sys.argv[1:] or ["chromium"]:
            browser_type = {"chromium": runtime.chromium, "webkit": runtime.webkit}[engine]
            check_cover_cache(browser_type)
            print(f"PASS {engine} cover cache: 12 cold requests, 0 repeat requests")
            browser = browser_type.launch()
            try:
                for width in (1280, 768, 320, 390, 430):
                    with isolated_page(browser, base, width) as page:
                        check_home(page, base)
                        if width < 768:
                            check_mobile_layout(page, base)
                        check_navigation(page, base)
                        check_search(page, base)
                        check_publication(page, base)
                        for route in ("config/NR-2077", "guide/start"):
                            check_discussion(page, base, route)
                    with isolated_page(browser, base, width) as page:
                        check_setup(page, base)
                    if width in (1280, 320):
                        with isolated_page(browser, base, width) as page:
                            check_game_library(page, base)
                    print(f"PASS {engine} {width}px: navigation, covers, drafts, setup, editing, replies and network isolation")
            finally:
                browser.close()


if __name__ == "__main__":
    main()
