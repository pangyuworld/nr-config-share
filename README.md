# nr-config-share

## OptiScalerNR 风格码社区

这里用于分享政宗SAMA 的 OptiScalerNR 风格码和讨论软件使用。帖子保存在本仓库的 GitHub Issues 中。社区只展示开放帖子，可以按标签筛选并展开查看 Markdown 正文。浏览和发布都无需手动填写个人访问令牌。[打开社区](https://pangyuworld.github.io/nr-config-share/)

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

公开仓库的 **Sync public issues** 工作流在 Issue 变更或追评新增、编辑、删除时更新 `issue-data` 分支的 `issues.json`，只收录开放 Issue 及其可见追评。访客默认读取这个公开列表，页面会显示列表更新时间。同步的公开内容会留在 `issue-data` 的提交历史中。

工作流默认使用仓库自带的 `GITHUB_TOKEN` 读取 Issue。若要使用你自己的只读令牌，使用仓库的 [Actions Secrets 设置](https://github.com/pangyuworld/nr-config-share/settings/secrets/actions)，新增名为 `ISSUES_READ_TOKEN` 的 **repository secret**，值为你的令牌。然后到 **Actions → Sync public issues → Run workflow** 选择 `main` 并执行一次。同步任务使用令牌调用 GitHub，生成的文件只包含公开 Issue 数据。页面在初次同步前会使用匿名 API，GitHub 对匿名请求的主限额是每个来源 IP 每小时 60 次。[GitHub API 限流](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api#primary-rate-limit-for-unauthenticated-users)

### 管理帖子

管理员可在仓库的 Issues 列表关闭不符合规则的帖子，或在原帖中删除不合规的追评。若使用 GitHub 的「隐藏评论」，可手动运行 **Sync public issues** 来更新快照。同步完成后，相应内容会从社区列表移除。重新打开 Issue 可恢复展示。可以在社区点「刷新」获取最新列表，GitHub 的文件缓存可能让更新延迟几分钟。已关闭的 Issue 和发布过的历史快照在 GitHub 上仍可访问。[管理仓库 Issues](https://github.com/pangyuworld/nr-config-share/issues)

### 让访客用 GitHub 登录后站内提交

访客可以用自己的 GitHub 账号授权并回到页面提交。社区使用腾讯云香港节点处理 GitHub 登录、发帖和追评。GitHub App 和授权服务的安装步骤见 [GitHub 登录部署说明](.github/issue-auth/README.md)。

### 部署到 GitHub Pages

1. 将页面文件和 Markdown 渲染所需的本地脚本提交到 GitHub 仓库的 `main` 分支。请保留根目录的 `.nojekyll`。
2. 打开仓库的 **Settings → Pages**，在 **Build and deployment** 下将 **Source** 选为 **Deploy from a branch**。
3. 选择 `main` 和 `/(root)`，点击 **Save**。如果你将文件放到其他分支，选择对应分支。
4. 完成部署后，在 **Settings → Pages** 打开站点链接。默认项目站点地址是 `https://OWNER.github.io/REPO/`，用户或组织站点的默认地址是 `https://OWNER.github.io/`。[配置 Pages 发布来源](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site#publishing-from-a-branch)

### 本地预览

在 `config.js` 填好目标仓库后，在项目目录运行以下命令。

```bash
python -m http.server 8000 --bind 127.0.0.1
```

服务器启动后，在浏览器查看页面。[打开本地预览](http://127.0.0.1:8000/)
