# GitHub Pages 站内 Issue 提交

GitHub Pages 负责界面和 OAuth 回调。腾讯云香港 Web 函数交换授权码，并以访客的 GitHub 身份向 `pangyuworld/nr-config-share` 发帖、追评或给社区帖子点赞。授权返回后恢复草稿，由访客再次点击提交。[GitHub App 用户授权](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/authenticating-with-a-github-app-on-behalf-of-a-user)

## GitHub App

1. 在 [GitHub App 注册页](https://github.com/settings/apps/new) 创建一个应用。**Homepage URL** 和 **Callback URL** 都填写 `https://nr.config.klang.top/`，包括末尾斜杠。迁移现有应用时，可以先将新地址添加为额外的 **Callback URL**，在切换期间保留旧回调。[GitHub App 回调 URL](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/about-the-user-authorization-callback-url)
2. 保留用户令牌过期设置。将 **Request user authorization (OAuth) during installation** 保持为未勾选，关闭 **Webhook → Active**。
3. 只额外授予仓库权限 **Issues → Read and write**。选择 **Any account**，让仓库外的访客也能授权。[注册 GitHub App](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/registering-a-github-app)
4. 打开 **Install App**，在仓库所有者账号中选择 **Only select repositories**，仅安装到 `nr-config-share`。在 **General** 页记录 **Client ID** 并生成 **Client secret**。[安装 GitHub App](https://docs.github.com/en/apps/using-github-apps/installing-your-own-github-app)

## 部署云函数

香港 SCF 的 `nr-config-issue-auth-hk` 使用 **Web 函数**、Node.js 20.19、256 MB 内存和 50 秒执行时限。上传包含 `scf_bootstrap`、`server.mjs` 和 `service.mjs` 的 ZIP，启动脚本运行 `node server.mjs`，监听 `9000`。函数 URL 开启公网访问，跨域响应和 GitHub 会话由服务代码校验。[腾讯云 Web 函数](https://cloud.tencent.com/document/product/583/56125) · [创建函数 URL](https://cloud.tencent.com/document/product/583/100227)

上海备用服务使用 CloudBase。

在 `cloud1` 环境创建 `nr-config-issue-auth`。用 Node.js 20.19 或兼容的较新运行时，类型选择 **HTTP 云函数**，监听 `9000`。入口是 `scf_bootstrap`，以 LF 换行保存并设置可执行权限。将 `scf_bootstrap`、`server.mjs` 和 `service.mjs` 放在上传 ZIP 的根目录。代码使用 Node.js 内置模块。每次调用 GitHub 的超时为 20 秒，函数执行超时设为 50 秒，为授权和追评各自的两次顺序调用留出余量。[HTTP 云函数部署](https://docs.cloudbase.net/cloud-function/develop/how-to-writing-functions-code) · [启动文件](https://docs.cloudbase.net/cloud-function/develop/scf-bootstrap)

更新现有函数时，在 **函数代码 → 上传代码** 选择 ZIP，通过「部署」旁的下拉菜单选择「部署且不安装依赖」。

函数环境变量如下。密钥保存在各自的函数配置，两个节点分别生成会话密钥。[CloudBase 环境变量](https://docs.cloudbase.net/cloud-function/v2/env-vars)

| 变量 | 值 |
| --- | --- |
| `GITHUB_CLIENT_ID` | GitHub App 的 Client ID |
| `GITHUB_CLIENT_SECRET` | GitHub App 的 Client secret |
| `SESSION_KEY` | 32 字节随机值的 Base64url 编码 |
| `PAGES_URL` | `https://nr.config.klang.top/`，用作允许的站点来源与 GitHub 授权回调 |

可在你自己的终端生成会话密钥。

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

现有香港和上海函数切换站点域名时，在两处更新 `PAGES_URL`。回调 URL 必须与 GitHub App 中填写的地址相同。将服务复制到其他项目时，还可设置 `GITHUB_REPOSITORY` 和 `GITHUB_REPOSITORY_ID`。`SESSION_KEY` 轮换后，访客需要重新授权。站内会话最长 8 小时，并受 GitHub 返回的令牌寿命约束。[GitHub App 用户令牌有效期](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app)

## 网关与验证

香港节点当前通过 SCF 默认函数 URL 提供服务。腾讯云控制台将默认公网 URL 标为测试用途，并指引正式服务绑定自定义 HTTPS 域名。上海节点通过 CloudBase HTTP 网关的 `/issue-auth` 路由转发给函数。[SCF 自定义域名](https://cloud.tencent.com/document/product/583/110861) · [CloudBase HTTP 网关路由](https://docs.cloudbase.net/service/access-cloud-function)

用当前站点来源向 `/issue-auth/health` 发出跨域 GET，确认响应允许该来源并包含 `configured: true` 和 `postLikes: true`。同时验证 `/issue-auth/auth/start` 的 `OPTIONS` 允许 `Content-Type`。登录后在同一标签页返回。香港和上海对照入口只验证登录，各自使用独立的浏览器会话。[香港对照入口](https://nr.config.klang.top/?auth-region=hk) · [上海对照入口](https://nr.config.klang.top/?auth-region=sh-test)

追评使用 `POST /issue-auth/issues/{编号}/comments`，与发帖复用同一个 GitHub App、HTTPS 路由和访客会话。更新 ZIP 后，可验证此路径的跨域预检以及未授权请求返回 `401`。GitHub App 现有的 Issues 读写权限覆盖追评。[创建 Issue 追评的 API 权限](https://docs.github.com/en/rest/issues/comments#create-an-issue-comment)

帖子点赞使用 `POST /issue-auth/issues/{编号}/like`，继续使用 GitHub App 的 Issues 读写权限和访客会话。空 JSON 对象查询总数和当前账号的点赞状态。提交时传入期望的 `liked` 状态及查询返回的短期 `target`，有效目标可直接用一次 GitHub 请求完成操作。更新 ZIP 后，先验证该路径跨域预检返回 `204`、未登录访问返回 `401`，再用普通 GitHub 访客账号验证点赞和取消。 [GitHub Reactions API](https://docs.github.com/en/graphql/reference/reactions)

GitHub 拒绝换码或资料查询失败时，页面会提示具体阶段并显示故障编号。开启日志投递的节点可以按编号查询失败阶段、错误类别和可用的上游 HTTP 状态。香港节点当前关闭日志投递。[GitHub 换码错误](https://docs.github.com/en/apps/oauth-apps/maintaining-oauth-apps/troubleshooting-oauth-app-access-token-request-errors)

默认节点由 `config.js` 的 `authApi` 决定。更换授权服务地址时，使用带 `/issue-auth` 的 HTTPS 地址，把该地址的来源加入 `index.html` 和 `issues.html` 的 `connect-src`，更新脚本版本后重新部署 Pages。换节点后需要重新登录。用有权在公开仓库发 Issue 的访客账号验证授权返回和草稿恢复，并检查提交的 Issue 作者。[创建 Issue 的 API 权限](https://docs.github.com/en/rest/issues/issues#create-an-issue)
