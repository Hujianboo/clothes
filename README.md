# Phaser Tear Reveal Demo

Vite + Phaser 3 实现的撕开小游戏 Demo：鼠标/触摸扫过的位置加入已撕区域，自动露出下层图片，并从整个已撕连通区域的外轮廓生成不透明白色不规则纸边。

## 开发运行

```powershell
cd C:\Users\felix\assets
npm install
npm run dev
```

打开终端输出的本地地址，通常是：

```text
http://127.0.0.1:5173
```

## 本地构建

```powershell
npm run build
```

构建产物输出到：

```text
C:\Users\felix\assets\dist
```

预览构建产物：

```powershell
npm run preview
```

## 文件

- `index.html`：Vite 页面入口。
- `src/game.js`：Phaser 核心玩法逻辑。
- `style.css`：页面样式。
- `package.json`：Vite/Phaser 依赖和脚本。
- `vite.config.js`：Vite 构建配置。
