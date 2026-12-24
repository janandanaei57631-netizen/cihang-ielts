# 词航 Cihang — IELTS 学习站

词航是一个面向雅思（IELTS）备考的英语学习网站（v35 原站源码），由 Hang Yu 开发维护。

功能包括：

- 雅思词汇学习与复习（词表、闪卡、测验）
- 阅读器（文章阅读、查词、生词本、阅读测验、OCR）
- 听力/口语练习（语音合成、录音）
- 写作词库与练习
- 学习进度、云端同步与离线学习

## 技术栈

- Next.js / React / TypeScript（vinext + Vite）
- Cloudflare Workers / D1 / R2（Drizzle ORM）
- Tailwind CSS

## 本地运行

需要 Node.js >= 22.13.0。

```bash
npm install
npm run dev
```

开发服务器默认在 http://localhost:5173 启动。

其他命令：

```bash
npm run build       # 构建
npm run start       # 本地运行构建产物
npm run typecheck   # 类型检查
npm test            # 运行测试
```

## 说明

本仓库为原站源码。体积较大的静态数据与第三方运行时库（`public/data/`、`public/dictionary/`、`public/dictionary-study/`、`public/reader-libs/` 等词典数据、OCR/PDF 库和字体文件）未包含在本仓库中，完整运行需要补齐这些静态资源。

## License

MIT © Hang Yu
