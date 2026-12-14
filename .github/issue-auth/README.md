# GitHub Pages 站内 Issue 提交

GitHub Pages 负责界面和 OAuth 回调。CloudBase 的 HTTP 云函数交换授权码，并以访客的 GitHub 身份向 `pangyuworld/nr-config-share` 创建 Issue 或回复开放的 Issue。授权返回后恢复草稿，由访客再次点击提交。[GitHub App 用户授权](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/authenticating-with-a-github-app-on-behalf-of-a-user)

## GitHub App

1. 在 [GitHub App 注册页](https://github.com/settings/apps/new) 创建一个应用。**Homepage URL** 和 **Callback URL** 都填写 `https://pangyuworld.github.io/nr-config-share/`，包括末尾斜杠。
2. 保留用户令牌过期设置。将 **Request user authorization (OAuth) during installation** 保持为未勾选，关闭 **Webhook → Active**。
3. 只额外授予仓库权限 **Issues → Read and write**。选择 **Any account**，让仓库外的访客也能授权。[注册 GitHub App](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/registering-a-github-app)
4. 打开 **Install App**，在仓库所有者账号中选择 **Only select repositories**，仅安装到 `nr-config-share`。在 **General** 页记录 **Client ID** 并生成 **Client secret**。[安装 GitHub App](https://docs.github.com/en/apps/using-github-apps/installing-your-own-github-app)

## CloudBase HTTP 云函数

在 `cloud1` 环境创建 `nr-config-issue-auth`。用 Node.js 20.19 或兼容的较新运行时，类型选择 **HTTP 云函数**，监听 `9000`。入口是 `scf_bootstrap`，以 LF 换行保存并设置可执行权限。将 `scf_bootstrap`、`server.mjs` 和 `service.mjs` 放在上传 ZIP 的根目录。代码使用 Node.js 内置模块。每次调用 GitHub 的超时为 20 秒，函数执行超时设为 50 秒，为授权和追评各自的两次顺序调用留出余量。[HTTP 云函数部署](https://docs.cloudbase.net/cloud-function/develop/how-to-writing-functions-code) · [启动文件](https://docs.cloudbase.net/cloud-function/develop/scf-bootstrap)

更新现有函数时，在 **函数代码 → 上传代码** 选择 ZIP，通过「部署」旁的下拉菜单选择「部署且不安装依赖」。

函数环境变量如下。把密钥只保存到 CloudBase 函数配置。[CloudBase 环境变量](https://docs.cloudbase.net/cloud-function/v2/env-vars)

| 变量 | 值 |
| --- | --- |
| `GITHUB_CLIENT_ID` | GitHub App 的 Client ID |
| `GITHUB_CLIENT_SECRET` | GitHub App 的 Client secret |
| `SESSION_KEY` | 32 字节随机值的 Base64url 编码 |

可在你自己的终端生成会话密钥。

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

需要将服务复制到其他项目时，可额外设置 `PAGES_URL`、`GITHUB_REPOSITORY` 和 `GITHUB_REPOSITORY_ID`。回调 URL 必须与 GitHub App 中填写的地址相同。`SESSION_KEY` 轮换后，访客需要重新授权。站内会话最长 8 小时，并受 GitHub 返回的令牌寿命约束。[GitHub App 用户令牌有效期](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app)

## 网关与验证

在 HTTP 网关添加 `/issue-auth` 路由指向函数。此路由让应用处理鉴权和 CORS。浏览器仅从 `https://pangyuworld.github.io` 调用该 API，Issue 写入由应用校验 GitHub 会话。不要修改其他业务路由。默认域名用于联调，正式使用建议绑定自定义 HTTPS 域名。[HTTP 网关路由](https://docs.cloudbase.net/service/access-cloud-function) · [默认域名限制](https://docs.cloudbase.net/service/alias)

用跨域 GET 请求 `/issue-auth/health`，确认响应包含 `configured: true`。同时验证 `/issue-auth/auth/start` 的 `OPTIONS` 允许 `Content-Type`。配置 `authPreviewApi` 后，[Pages 首页](https://pangyuworld.github.io/nr-config-share/) 会显示「站内提交测试中」。点击「提交 Issue」或「GitHub 登录」时才调用测试服务。登录后在同一标签页返回。

追评使用 `POST /issue-auth/issues/{编号}/comments`，与发帖复用同一个 GitHub App、HTTPS 路由和访客会话。更新 ZIP 后，可验证此路径的跨域预检以及未授权请求返回 `401`。GitHub App 现有的 Issues 读写权限覆盖追评。[创建 Issue 追评的 API 权限](https://docs.github.com/en/rest/issues/comments#create-an-issue-comment)

GitHub 拒绝换码或资料查询失败时，页面会提示具体阶段并显示故障编号。管理员可以用编号查询函数日志。日志记录失败阶段、错误类别和可用的上游 HTTP 状态。[GitHub 换码错误](https://docs.github.com/en/apps/oauth-apps/maintaining-oauth-apps/troubleshooting-oauth-app-access-token-request-errors)

正式启用 Pages 登录时，将 `config.js` 的 `authApi` 设置为带 `/issue-auth` 的正式 HTTPS 地址，将该地址的来源添加到 `index.html` 的 `connect-src`，再部署 Pages。用有权在公开仓库发 Issue 的访客账号验证授权返回和草稿恢复，并检查提交的 Issue 作者。[创建 Issue 的 API 权限](https://docs.github.com/en/rest/issues/issues#create-an-issue)
