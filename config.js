window.ISSUES_CONFIG = {
  // 页面默认读取这个仓库。两项都留空时，从默认 GitHub Pages 地址自动识别。
  owner: "pangyuworld",
  repo: "nr-config-share",
  // 优先读取仓库 issue-data 分支中的公开 Issue 列表。
  publicSnapshot: true,
  // 授权 API 的完整 HTTPS 地址，可包含路径前缀。启用时将其来源加入 index.html 的 connect-src。
  authApi: "https://1544986233-cmor512o7l.ap-hongkong.tencentscf.com/issue-auth",
  // 上海 CloudBase 的授权地址。正常页面优先使用 authApi，上海对照入口使用此地址。
  authPreviewApi: "https://cloud1-d6gxfz7i384fc69bb-1544986233.ap-shanghai.app.tcloudbase.com/issue-auth",
  // 通过 ?auth-region=hk 选用香港登录测试服务。
  authHongKongApi: "https://1544986233-cmor512o7l.ap-hongkong.tencentscf.com/issue-auth",
};
