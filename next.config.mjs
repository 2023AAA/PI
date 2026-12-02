/** @type {import('next').NextConfig} */

// 通过环境变量切换部署目标：
// - 默认（Vercel / 本地）：根路径，标准 next build
// - GitHub Pages：静态导出到 out/，并设置仓库子路径 basePath
const isGithubPages = process.env.DEPLOY_TARGET === "github-pages";
// 仓库名，用于 GitHub Pages 的子路径，例如 /tank-battle
const repoName = process.env.GITHUB_REPOSITORY
  ? `/${process.env.GITHUB_REPOSITORY.split("/")[1]}`
  : "";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  ...(isGithubPages
    ? {
        output: "export",
        basePath: repoName,
        assetPrefix: repoName || undefined,
        images: { unoptimized: true },
        trailingSlash: true,
      }
    : {}),
};

export default nextConfig;
