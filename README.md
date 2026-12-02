# 技术爬爬虾大战 (Tank Battle)

[![Deploy to GitHub Pages](https://github.com/2023AAA/PI/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/2023AAA/PI/actions/workflows/deploy-pages.yml)
[![Live Demo](https://img.shields.io/badge/demo-GitHub%20Pages-brightgreen)](https://2023AAA.github.io/PI/)

使用 **Next.js 15 + React 19 + TypeScript + Canvas 2D** 编写的经典技术爬爬虾大战游戏。

## 玩法

| 按键 | 功能 |
| --- | --- |
| `W` `A` `S` `D` / 方向键 | 移动坦克 |
| `空格` | 开火 |
| `P` | 暂停 / 继续 |

保护右下角基地，消灭所有敌人即可过关。

## 本地开发

```bash
npm install
npm run dev        # http://localhost:3000
```

## 构建

```bash
npm run build      # 标准构建（用于 Vercel 等 Node 环境）
npm start          # 生产模式本地预览
```

## 部署

### 方案 A：Vercel（推荐，零配置）

1. 在 [vercel.com](https://vercel.com) 点击 **Add New → Project**，导入本仓库。
2. Framework Preset 会自动识别为 **Next.js**，无需修改任何配置，点击 **Deploy**。
3. 之后每次推送到 `main` 都会自动部署；Pull Request 会生成预览环境。

### 方案 B：GitHub Pages（静态导出）

仓库已内置工作流 `.github/workflows/deploy-pages.yml`，推送 `main` 自动构建并发布：

1. 进入 GitHub 仓库 **Settings → Pages**。
2. **Build and deployment → Source** 选择 **GitHub Actions**。
3. 推送代码后，工作流会运行 `npm run build:static`（静态导出到 `out/`），
   并部署到 `https://<用户名>.github.io/<仓库名>/`。

> 静态导出时通过 `DEPLOY_TARGET=github-pages` 启用 `output: 'export'`，
> 并自动以仓库名作为 `basePath`，因此必须通过上述工作流构建，
> 不要手动执行普通 `next build` 再上传。

本地预览静态产物：

```bash
npm run build:static
npx serve out          # 或任意静态服务器
```

## 项目结构

```
app/                  # App Router 页面与全局样式
components/Game.tsx   # Canvas 渲染、主循环、输入、HUD
lib/game.ts           # 纯游戏逻辑（地图、坦克、子弹、碰撞、AI）
.github/workflows/    # GitHub Pages 自动部署
```
