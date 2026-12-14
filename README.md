# nr-config-share

## GitHub Issues 页面

在 GitHub Pages 上浏览仓库的 Issue，按状态筛选，展开条目查看 Markdown 正文。普通入口的访客可以填写标题和正文，再点「到 GitHub 提交」确认创建。个人令牌可用于站内提交，也可以从登录测试入口使用 GitHub 账号。站点由静态文件组成，可以直接发布。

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

公开仓库的 **Sync public issues** 工作流在 Issue 变更后更新 `issue-data` 分支的 `issues.json`。访客默认读取这个公开列表，页面会显示列表更新时间。同步内容包含标题和正文等公开字段，更新记录会留在 `issue-data` 的提交历史中。GitHub 的文件缓存可能让页面延迟几分钟显示更新。

工作流默认使用仓库自带的 `GITHUB_TOKEN` 读取 Issue。若要使用你自己的只读令牌，使用仓库的 [Actions Secrets 设置](https://github.com/pangyuworld/nr-config-share/settings/secrets/actions)，新增名为 `ISSUES_READ_TOKEN` 的 **repository secret**，值为你的令牌。然后到 **Actions → Sync public issues → Run workflow** 选择 `main` 并执行一次。同步任务使用令牌调用 GitHub，生成的文件只包含公开 Issue 数据。页面在初次同步前会使用匿名 API，GitHub 对匿名请求的主限额是每个来源 IP 每小时 60 次。[GitHub API 限流](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api#primary-rate-limit-for-unauthenticated-users)

### 配置站内提交令牌

1. 在 GitHub 创建 **Fine-grained personal access token**，选择目标仓库所在的账号或组织，并将仓库访问范围设为该仓库。
2. 在 **Repository permissions** 中，将 **Issues** 设为 **Read and write**。如果只需要看私有仓库的 Issue，**Read-only** 即可。组织可能要求先审批令牌。[创建令牌的官方步骤](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens#creating-a-fine-grained-personal-access-token)
3. 打开已部署的页面，在页头点击 **令牌设置**，把令牌粘贴到遮罩输入框。令牌只保存在当前页面的内存中，只发送给 `api.github.com`，刷新页面或手动清除后需要重新输入。

`config.js` 和其他静态文件会随站点发布。供同步任务使用的令牌请放在 Actions Secrets。若访问者无法为该仓库创建细粒度令牌，可以使用表单中的 GitHub 跳转入口，由 GitHub 预填内容并确认创建。若仓库要求使用模板且预填链接无法打开，请从仓库的 **Issues → New issue** 选择模板。[细粒度令牌的适用范围](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens#fine-grained-personal-access-tokens-limitations) · [GitHub 预填 Issue](https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/creating-an-issue#creating-an-issue-from-a-url-query)

### 让访客用 GitHub 登录后站内提交

注册一个 GitHub App 并部署 CloudBase 授权服务后，访客可以用自己的 GitHub 账号授权并回到页面提交。安装和启用步骤见 [GitHub 登录部署说明](.github/issue-auth/README.md)。

### 部署到 GitHub Pages

1. 将 `index.html`、`styles.css`、`app.js`、`config.js` 和 `.nojekyll` 提交到 GitHub 仓库的 `main` 分支根目录。请保留 `.nojekyll` 文件名前的点。
2. 打开仓库的 **Settings → Pages**，在 **Build and deployment** 下将 **Source** 选为 **Deploy from a branch**。
3. 选择 `main` 和 `/(root)`，点击 **Save**。如果你将文件放到其他分支，选择对应分支。
4. 完成部署后，在 **Settings → Pages** 打开站点链接。默认项目站点地址是 `https://OWNER.github.io/REPO/`，用户或组织站点的默认地址是 `https://OWNER.github.io/`。[配置 Pages 发布来源](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site#publishing-from-a-branch)

### 本地预览

在 `config.js` 填好目标仓库后，在项目目录运行以下命令。

```bash
python -m http.server 8000 --bind 127.0.0.1
```

服务器启动后，在浏览器查看页面。[打开本地预览](http://127.0.0.1:8000/)
