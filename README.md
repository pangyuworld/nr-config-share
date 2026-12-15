# 画质折腾局

**Radeon & OptiScaler Community**

A 卡玩家的 OptiScaler 交流社区。分享风格码，交流超分技术，折腾游戏画质。

[论坛门户](https://nr.config.klang.top/)展示游戏库和当前开放的 GitHub Issues。首页、社区讨论、搜索和游戏详情共用 `issue-data` 分支的帖子索引，打开帖子后才读取该帖正文、风格码和评论。索引为空时显示「暂无讨论」，读取失败时提示暂时无法加载。软件教程、大神特调和友情链接暂时留空。

点击[发帖](https://nr.config.klang.top/#/write)时，未登录的访客先完成 GitHub 授权，随后进入编辑器。已有会话的访客直接进入编辑器。游戏详情的发帖入口会自动带入游戏名，追评使用 [GitHub 公开讨论页](https://nr.config.klang.top/issues.html)。门户会根据 Markdown 头部的 `game` 字段关联游戏，相同名称、ID 或唯一别名均可匹配。

帖子和追评可以显示 GitHub Issues 的原生图片附件。在 GitHub 的 Issue 编辑框中拖入或粘贴图片后，可以把自动生成的 Markdown 复制到社区的正文或追评里。文件由 GitHub 托管。[GitHub 附件说明](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/attaching-files)

## 留言板

从主导航进入留言板，可以提交平台功能建议和使用问题。填写标题和说明，首次提交时使用 GitHub 登录。留言在独立列表中公开展示，展开后可查看内容和追评。[打开留言板](https://nr.config.klang.top/issues.html?board=feedback)

留言使用同一仓库的 GitHub Issues。站内提交的留言标题以 `[平台反馈]` 开头，便于研发在仓库的 Issues 中查找。同步根据正文第一行的 `<!-- nr:feedback -->` 或仓库 Issue 标签 `platform-feedback` 识别留言。维护者可用这个标签把现有 Issue 归入留言板。[查看仓库 Issues](https://github.com/pangyuworld/nr-config-share/issues)

## 公开内容与本地预览

- 静态文件默认使用公开模式。`data.js` 仅包含游戏库、表单选项和空集合。浏览器旧版体验账号、帖子、草稿和评论不会进入公开列表。
- 演示内容单独保存在本机的 `local-fixtures.js`，该文件被 Git 忽略。仅当文件存在时，`preview.py` 才将其附加到本机的 `data.js` 响应，并启用模拟登录和本地编辑器。公开页面不会请求这个文件。
- 本地体验模式的帖子、评论和登录状态使用 `nr.local.v1` 保存，草稿键以 `nr:editor:v1:` 开头。公开模式单独保存布局偏好。正式发帖与预览使用独立的配置记录。

## 本地运行

在项目根目录执行以下命令，然后打开[本机首页](http://127.0.0.1:8173/)。首次预览时将[游戏封面仓库](https://github.com/pangyuworld/nr-game-covers)克隆到论坛的同级目录。已有该目录时只需运行最后一行。

```sh
git clone https://github.com/pangyuworld/nr-game-covers.git ../nr-game-covers
python3 -B preview.py
```

若希望保留本机演示数据，同时查看公开版式和留言板，可在另一终端运行 `python3 -B preview.py --no-demo --port 8174`，打开[本机公开版预览](http://127.0.0.1:8174/)。这个模式会读取 GitHub 的公开帖子和留言，封面仍来自本机。

端口被占用时可加 `--port 8180`。服务只监听 `127.0.0.1`，仅提供门户使用的静态文件。按 Ctrl+C 停止。手机布局可用浏览器的响应式视图在 767 像素及以下预览。

## 帖子的可选信息

- 「风格码」保存在 Markdown 正文里，使用标记为 `optiscalernr` 的围栏代码块。门户的帖子详情支持展开和一键复制，未填写时隐藏该区域。
- 「主机配置与软件版本」支持填写显卡、处理器、内存、分辨率、OptiScalerNR 版本、游戏版本、显卡驱动版本和操作系统。填写的项目会随帖子公开，不占用自定义标签数量。可在门户查看运行环境，筛选相同配置或搜索型号。
- 发布成功后，浏览器通过 `localStorage` 记住配置，下次发帖自动带入。游戏版本按游戏分别保存。「本帖不附带配置」可跳过这一次，保留之前记住的配置。

## 帖子点赞

社区帖子列表展示 GitHub Issue 的 👍 数量。打开帖子并用 GitHub 登录后，可以点赞或取消，当前详情会更新为 GitHub 返回的结果。公开列表在现有 Issue 同步时更新赞数。点赞通过现有授权云函数提交，留言板沿用独立的留言和追评流程。

## 游戏库

[游戏库](https://nr.config.klang.top/#/games) 收录 42 款游戏。列表显示游戏封面和名称，打开游戏即可浏览相关帖子或为该游戏发帖。

游戏库每页最多显示 12 款。输入中英文游戏名、简称或画面特点即可搜索整个游戏库，也可以用空格组合关键词，例如 `大表哥2 草甸`。修改或清空搜索会回到第一页。刷新页面或从详情返回时会保留页码和关键词。

维护游戏库时在 `data.js` 的 `games` 中保留稳定的 `id`，以便关联帖子和游戏版本。常用别名可加入 `aliases`，用于搜索和匹配帖子里的游戏名。

### DLSS 5 相关条目

- 《地铁 2033 重制版》和《地铁：最后的曙光 重制版》标为「DLSS 5 媒体实测」。媒体在两作的 PC 次世代更新中发现了神经渲染选项，发行商补丁说明写的是 DLSS。 [OC3D 实测](https://overclock3d.net/news/software/metro-2033-last-light-redux-next-gen-adds-surprise-dlss-5-nr-update/) · [发行商补丁说明](https://www.deepsilver.com/games/metro2039/news/metro-redux-next-gen-update-everything-that-s-changed)
- 《辐射：新维加斯》和《镜之边缘》首作可通过公开的社区模组体验神经渲染。 [New Vegas RTX 发布讨论](https://www.reddit.com/r/FalloutMods/comments/1x90u02/fnv_fallout_new_vegas_rtx_has_released_rtx_remix/) · [Mirror’s Edge RTX 发布页](https://github.com/softsoundd/dxvk-remix-mirrorsedge/releases)
- 《EA SPORTS FC 26》和《辐射 4》标为「DLSS 5 技术演示」。现场媒体将 NVIDIA 的足球演示识别为 FC 26。《辐射 4》的画面对比来自仍在早期体验阶段的 Fallout 4 RTX 社区模组。 [GTC 演示](https://www.youtube.com/watch?v=S0X4-1eQ55Q) · [现场报道](https://www.tomsguide.com/computing/live/nvidia-gtc-2026-live) · [NVIDIA 模组对比](https://www.nvidia.com/en-us/geforce/news/dlss-5-faster-ai-model-hogwarts-legacy-rtx-spark-laptops/) · [早期体验报道](https://www.dsogaming.com/mods/fallout-4-rtx-path-tracing-mod-released-in-early-access/)

### 封面资源

[独立封面仓库](https://github.com/pangyuworld/nr-game-covers/tree/main/covers)保存 42 张横版原图，以游戏 ID 命名，保留 JPG、WebP 或 PNG 格式。19 张来自[咸鱼单机](https://www.xianyudanji.gg/pcdj)，其余来自 Steam 商店、游戏官网和 NVIDIA。[资源清单](https://github.com/pangyuworld/nr-game-covers/blob/main/covers/manifest.json) 记录来源、尺寸、字节数、SHA-256 校验值及版本备注。图片使用许可请向相应权利人核实。

首页、配置列表、搜索结果和游戏库共用一套封面。图片随浏览按需加载，加载失败时回退到插画。

- **本机预览**使用 `preview.py` 将 `/assets/game-covers/` 映射到同级的 `../nr-game-covers/covers/`，不请求 GitHub。图片地址带有版本号，浏览器可缓存一年。页面、脚本和样式继续使用 `no-store`。在本机调试同名图片且还未更新版本号时，可强制刷新查看改动。
- **HTTPS 静态站点**从 GitHub Raw 加载固定提交的封面。`cover-worker.js` 只缓存该版本成功返回的封面，命中缓存时无需再次访问 GitHub。新版本启用后会清理本项目旧版封面缓存。浏览器不支持 Service Worker 或禁用缓存时仍可直接加载图片。清理站点数据或浏览器回收空间后，访问相应游戏会重新下载封面。

更新时先在封面仓库提交图片和清单并推送，核对公开图片地址可用后，将 `views.js` 的 `coverRevision` 更新为该次提交的完整 SHA。若文件名变化，同步更新 `data.js` 的 `cover` 字段。新增文件后重启本地预览服务。发布论坛时将 `cover-worker.js` 与 `index.html` 放在同一目录。

## 本地验收

使用 Node.js 20 或更高版本运行生成器和公开页面测试。浏览器测试还需要 Python Playwright 和对应的浏览器，省略浏览器参数时只运行 Chromium。

```sh
node --test tests/build_issue_files.mjs tests/post_likes_service.mjs tests/github_attachments.mjs
python3 -B tests/public_portal.py chromium webkit
python3 -B tests/local_portal.py chromium webkit
```

第一条命令验证公开索引、详情文件、点赞服务和 GitHub 附件渲染。第二条命令拦截网络请求，用生成器实际输出的文件验证留言和讨论分流、帖子点赞、列表只读索引、详情按需读取、失败重试和旧快照兼容。第三条命令需要本机演示文件和同级封面仓库，在临时本机端口启动预览服务，使用独立浏览器环境验证封面缓存、导航、搜索、按游戏查看帖子、手机布局切换、发帖编辑、评论回复和刷新恢复。缓存测试使用临时浏览器配置，统计连续两次打开游戏库时实际到达本地服务器的封面请求。常规浏览测试出现站外请求、异常响应、控制台错误或页面异常时会报错。

## GitHub 公开讨论

公开讨论和留言板共用 `issues.html`，普通帖子从门户的 `/#/write` 发布。两页共用 GitHub 授权服务和会话。GitHub 登录回调返回项目根地址，由门户恢复本次发帖草稿或交还给原板块。本机演示使用独立草稿和本地模拟账号。

<details>
<summary>公开讨论页接入与部署说明</summary>

## 画质折腾局 · GitHub 公开讨论

这里用于分享 OptiScalerNR 风格码和讨论软件使用。帖子保存在本仓库的 GitHub Issues 中。社区只展示开放帖子，可以按标签筛选并展开查看 Markdown 正文。浏览和发布都无需手动填写个人访问令牌。[打开公开讨论](https://nr.config.klang.top/issues.html)

### 发布与标签

填写标题和 Markdown 正文，可勾选「风格码分享」「软件讨论」，也可填写相关游戏和自定义标签。自定义标签用逗号或顿号分隔。已经有 Markdown 文档时，可直接粘贴带头部的全文。页面会将游戏名称和去重后的标签写入 Issue 正文开头。

````markdown
---
game: "赛博朋克 2077"
tags:
  - 风格码分享
  - DLSS
---

## 适用场景

说明使用的游戏或配置，并用 Markdown 代码块粘贴风格码。
````

同样支持 `tags: [风格码分享, DLSS]`。每篇帖子最多添加 12 个不同标签，每个标签最多 50 个字符。社区把头部标签显示在帖子列表里，也保留仓库已有的 GitHub Issue 标签供筛选。站内发布只写正文的头部标签。

首次点击「提交 Issue」会进入 GitHub 授权。在同一标签页返回后，标题、正文、相关游戏和标签会恢复，确认后再点「提交 Issue」即可发布。

### 追评

展开开放帖子即可查看追评和发布 Markdown 回复。首次发布追评时，授权 GitHub 后会返回原帖并恢复草稿。点「发布追评」后，回复会以你的 GitHub 账号出现在同一个 Issue 的讨论串中。

### 配置目标仓库

仓库根目录的 `config.js` 已指向 `pangyuworld/nr-config-share`。连接其他仓库时，修改 `owner` 和 `repo`。如果 Pages 和 Issues 在同一个仓库且使用默认的 `github.io` 地址，也可以将两项留空，让页面自动识别。

```js
window.ISSUES_CONFIG = {
  owner: 'pangyuworld',
  repo: 'nr-config-share',
};
```

确认目标仓库已在 **Settings → General → Features** 中启用 **Issues**。如果切换到没有同步工作流的仓库，可以把 `publicSnapshot` 设为 `false`，页面将直接请求 GitHub API。

### 让访客免令牌查看 Issue

[Sync public issues](https://github.com/pangyuworld/nr-config-share/actions/workflows/sync-issues.yml) 会在开帖、编辑、关帖、重开、标签变更或评论增删改时运行。工作流读取公开仓库中的开放 Issue 和可见评论，跳过 Pull Request，在 [`issue-data` 分支](https://github.com/pangyuworld/nr-config-share/tree/issue-data) 一次提交索引和有变化的详情文件。内容没有变化时跳过提交。

| 文件 | 内容与读取时机 |
| --- | --- |
| `issues.json` | 第 2 版索引。列表显示标题、作者、发布时间、游戏、标签、配置、回复数和最后回复时间。留言的索引项额外带有 `kind: "feedback"`。公开搜索只查索引中的讨论帖信息和关联游戏，不搜索正文或风格码。 |
| `issues/<编号>.json` | 单条 Issue 的原始 Markdown 和可见评论。打开门户帖子、展开讨论或留言、直达回复时才读取对应文件。 |

每篇帖子的 `revision` 随帖子或可见评论的内容变化。浏览器用该值区分缓存，同一页面重复打开时可复用已有详情。如果索引和详情版本不同，页面会提示重新加载。关帖后索引移除该帖，同时删除当前分支上的对应详情文件，重开后重新生成。旧提交仍保留在 Git 历史中。

工作流默认使用仓库自带的 `GITHUB_TOKEN` 读取 Issue。若要使用你自己的只读令牌，使用仓库的 [Actions Secrets 设置](https://github.com/pangyuworld/nr-config-share/settings/secrets/actions)，新增名为 `ISSUES_READ_TOKEN` 的 **repository secret**，值为你的令牌。然后到 **Actions → Sync public issues → Run workflow** 选择 `main` 并执行一次。同步任务使用令牌调用 GitHub，生成的文件只包含公开 Issue 数据。独立讨论页在初次同步前会使用匿名 API，GitHub 对匿名请求的主限额是每个来源 IP 每小时 60 次。[GitHub API 限流](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api#primary-rate-limit-for-unauthenticated-users)

### 管理帖子

管理员可在仓库的 Issues 列表关闭不符合规则的帖子，或在原帖中删除不合规的追评。若使用 GitHub 的「隐藏评论」，可手动运行 **Sync public issues** 来更新快照。同步完成后，相应内容会从社区列表移除。重新打开 Issue 可恢复展示。可以在社区点「刷新」获取最新列表，GitHub 的文件缓存可能让更新延迟几分钟。已关闭的 Issue 和发布过的历史快照在 GitHub 上仍可访问。[管理仓库 Issues](https://github.com/pangyuworld/nr-config-share/issues)

### 让访客用 GitHub 登录后站内提交

访客可以用自己的 GitHub 账号授权并回到页面提交。社区使用腾讯云香港节点处理 GitHub 登录、发帖和追评。GitHub App 和授权服务的安装步骤见 [GitHub 登录部署说明](.github/issue-auth/README.md)。

### 部署到 GitHub Pages

1. 将页面文件和 Markdown 渲染所需的本地脚本提交到 GitHub 仓库的 `main` 分支。请保留根目录的 `.nojekyll`。
2. 打开仓库的 **Settings → Pages**，在 **Build and deployment** 下将 **Source** 选为 **Deploy from a branch**。
3. 选择 `main` 和 `/(root)`，点击 **Save**。如果你将文件放到其他分支，选择对应分支。
4. 完成部署后，在 **Settings → Pages** 打开站点链接。默认项目站点地址是 `https://OWNER.github.io/REPO/`，用户或组织站点的默认地址是 `https://OWNER.github.io/`。[配置 Pages 发布来源](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site#publishing-from-a-branch)
5. 本站在 **Custom domain** 中使用 `nr.config.klang.top`。在阿里云 `klang.top` 的公网权威解析中添加 `CNAME`，主机记录填写 `nr.config`，目标填写 `pangyuworld.github.io`。证书就绪后，在 **Settings → Pages** 中启用 **Enforce HTTPS**。[配置自定义域名](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site#configuring-a-subdomain)

### 本地预览

在 `config.js` 填好目标仓库后，在项目目录运行以下命令。

```bash
python -m http.server 8000 --bind 127.0.0.1
```

服务器启动后，在浏览器查看页面。[打开本地预览](http://127.0.0.1:8000/)

</details>
