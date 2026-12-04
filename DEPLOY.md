# 精灵成长图鉴 · 正式托管部署手册

> 目标：同一份源码推一次 `main`，Cloudflare Pages（主力）+ GitHub Pages（备用镜像）同时更新。
> 适用对象：接手员工 / 需求方。操作前先读第 0 节。

---

## 0. 前置条件（当前状态）

| 项 | 状态 | 说明 |
|---|---|---|
| 本地 git 仓库 | ✅ 已初始化 | 首次提交 `a69cfed`，最新 `5e61feb`（2026-12-04，交接整理） |
| GitHub 账号 | ✅ 已确认：`muyangfan` | 连接器已激活，但**无建仓库权限**（403） |
| GitHub 仓库 | ✅ 已创建 | `https://github.com/muyangfan/roco-growth-dex`（Public） |
| 代码推送 | ✅ 已完成 | 推送到 `main` 即触发双平台自动重建 |
| GitHub Pages | ✅ 已上线 | `https://muyangfan.github.io/roco-growth-dex/`（Actions 构建成功，首页/详情页/首领页均 200） |
| Cloudflare Pages | ✅ 已上线 | `https://roco-growth-dex.pages.dev/`（构建命令 `node tools/build-site.js`，输出 `site`，NODE_VERSION=20；首页/详情页/首领页均 200） |
| 站点源码 | ✅ 就绪 | `data/site/` + `web/site-template/` + `tools/build-site.js` |
| CI 工作流 | ✅ 已写 | `.github/workflows/deploy-pages.yml` |
| `.gitignore` | ✅ 已写 | 排除 `site/`（CI 从源码构建）、dist、node_modules、build/python、参考资料等约 2.2GB |

> 权限说明：WorkBuddy GitHub 连接器为只读集成——`get_me` / `search_repositories` 可用，`create_repository` 返回 403。
> 因此仓库创建必须由账号主人在 github.com 网页端完成；仓库建好后可用连接器推送文件，或在本地执行 `git push`。
> 凭据已缓存在 Windows 凭据管理器，本地 `git push` **无需再带 Token**。

---

## 1. 本地推送流程（每次更新都走这里）

```bash
cd D:/WorkBuddyPro/洛克王国助手

# 1) 改数据或模板后，先本地验证（139/139 全绿才算完成；新增线须先补断言）
node tools/build-site.js
node tools/check-site.js

# 2) 提交并推送
git add data/site web/site-template tools/build-site.js tools/check-site.js .github DEPLOY.md HANDOVER.md
git commit -m "更新图鉴：<本次改动摘要>"
git push origin main
```

推送后两条流水线自动跑：GitHub Actions 构建部署；Cloudflare Pages 检测仓库变更自动构建部署。约 1 分钟生效。

---

## 2. GitHub Pages 配置（一次性）

1. 在 GitHub 建仓库（建议名 `roco-growth-dex`），**Public**（Pages 免费版要求公开仓库；私有需付费计划）。
2. 本地关联并推送：
   ```bash
   git remote add origin https://github.com/<你的用户名>/roco-growth-dex.git
   git push -u origin main
   ```
3. 仓库页面 → **Settings → Pages** → Build and deployment：
   - Source 选 **GitHub Actions**（不要选 Deploy from a branch）。
4. 等待 Actions 里 `部署精灵成长图鉴到 GitHub Pages` 跑绿；访问地址形如 `https://<用户名>.github.io/roco-growth-dex/`。
5. 站点使用全部相对路径，已验证兼容仓库名子路径，无需改代码。

---

## 3. Cloudflare Pages 配置（一次性）

1. 登录 Cloudflare Dashboard → **Workers & Pages → Create → Pages → Connect to Git**。
2. 选 GitHub → 授权 → 选同一个仓库 `roco-growth-dex`。
3. 构建设置：

   | 字段 | 值 |
   |---|---|
   | Production branch | `main` |
   | Build command | `node tools/build-site.js` |
   | Build output directory | `site` |
   | Node.js version | 20（在 Environment variables 加 `NODE_VERSION=20`） |

4. Save and Deploy。每次 push 自动重建。默认域名形如 `https://roco-growth-dex.pages.dev`。
5. 国内访问建议后续绑定自有域名（Cloudflare 直连较稳）；GitHub Pages 保留为备用镜像。

---

## 4. 双平台一致性检查（每次更新后）

- 两个地址都能打开首页；搜索框能搜到新加入的精灵。
- 抽查一个详情页：`?scene=pvp&rn=2` 性格筛选菜单、队伍回落提示正常。
- GitHub Actions 显示绿色；Cloudflare Pages 部署记录显示 Success。

---

## 5. 注意事项与已知限制

1. **不要提交大文件**：`.gitignore` 已排除 `dist/`、`node_modules/`、`build/python/`、参考资料目录。若 `git status` 出现这些，先检查 `.gitignore` 是否被改动。
2. **校验必须过**：CI 里 `check-site.js` 失败会中断部署；本地先跑一遍避免推上去才失败。
3. **搜索引擎收录**：正式托管后百度/谷歌收录需数天到数周，属正常，不是部署失败。
4. **旧在线链接**：WorkBuddy 内置发布链接 `https://roco-growth-dex.app.workbuddy.host/?sharecode=WVCAUXUPYB` 已于 2026-12-04 19:13 下线（action=unpublish），当前对外仅 GitHub Pages + Cloudflare Pages 两个正式地址。
5. **待办**：项目首次提交前若还有 `_probe_*.wiki` 等临时文件，按 `.gitignore` 已自动排除，无需手动删除。

---

## 6. 当前仓库初始化记录

- 2026-12-04：完成 `git init`、`.gitignore`、CI 工作流、本手册。
- 首次提交：由执行者完成（见工作日志）。
