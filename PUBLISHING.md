# 发布与分发

三种方式，按「对方需要做什么」从轻到重排列。

## 1. 发一个离线安装包（最快，适合朋友）

`npm pack` 会生成 `ggboy123-dsh-xiangqi-1.9.2.tgz`（约 17 MB）。把它发给对方，对方执行：

```sh
dsh plugin add ./ggboy123-dsh-xiangqi-1.9.2.tgz
```

桌面端也可以在「设置 → 插件」里选择本地安装包。

## 2. 发布到 npm（推荐，对方一条命令）

```sh
cd dsh-xiangqi
npm login          # 使用 ggboy123 账号
npm publish        # 包名 @ggboy123/dsh-xiangqi，publishConfig 已设为 public
```

发布后对方执行：

```sh
dsh plugin add @ggboy123/dsh-xiangqi
```

注意：刚发布的 24 小时内，`dsh plugin add` 可能解析到旧版本；要马上安装请写死版本：`dsh plugin add @ggboy123/dsh-xiangqi@1.9.2`。

## 3. 上架插件市场（别人能在 Discover / dsh-market 里搜到）

前提：代码放在公开 GitHub 仓库，仓库创建满 1 天，`package.json` 声明 `dsh.bundle`，仓库加 `dsh-plugin` topic。

1. 建 GitHub 仓库（例如 `ggboy123/dsh-xiangqi`），推送代码，并在 `package.json` 加 `"repository": "https://github.com/ggboy123/dsh-xiangqi"`。
2. Fork `awesome-dsh-plugin/awesome-dsh-plugin`。
3. 新建 `data/plugins/ggboy123__dsh-xiangqi.yml`：

```yaml
url: https://github.com/ggboy123/dsh-xiangqi
name: ggboy123/dsh-xiangqi
category: fun
description:
  en: Chinese chess with a local engine, 93,625 annotated game records with per-move commentary, skins, review mode and hints.
  zh: 中国象棋：本地引擎、93,625 局棋谱与逐手讲解、换肤、复盘、提示与对局辅助。
```

4. 提 PR。合并后 README 与市场索引会自动重建。

## 版本升级

改 `package.json` 的 `version`，重新 `npm publish`，再更新市场条目里对应版本（如走 `dsh-plugin-toolkit release` 会自动完成打 tag、等 registry、更新索引）。

