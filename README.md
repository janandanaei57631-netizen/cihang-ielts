# 词航 Cihang — IELTS Vocabulary Trainer

一个轻量、零构建的 IELTS 词汇学习网站，由 Hang Yu 为自己的雅思备考而做，
现开源供其他考生使用和改进。原站部署在 ChatGPT Sites，本仓库是可独立运行的开源版。

A lightweight, zero-build IELTS vocabulary trainer built by Hang Yu for his own
IELTS preparation, now open-sourced for other learners.

## 功能 Features

- **词表浏览** — 120 个 IELTS 核心学术词汇，含音标、中文释义、例句、主题分类；
  支持按单词/释义搜索、按主题和学习状态筛选
- **闪卡复习** — 随机抽取未掌握单词，翻卡看释义，标记认识/不认识，支持浏览器语音发音
- **测验** — 每轮 10 题四选一（选中文释义），即时反馈并更新掌握状态
- **本地进度** — 已掌握/学习中状态与测验正确率保存在浏览器 localStorage，无需注册、无后端

## 运行 Run

无需构建、无需安装依赖：

```bash
git clone https://github.com/janandanaei57631-netizen/cihang-ielts.git
cd cihang-ielts
# 直接用浏览器打开 index.html，或起一个静态服务器：
python3 -m http.server 8000
# 然后访问 http://localhost:8000
```

## 结构 Structure

| 文件 | 说明 |
|---|---|
| `index.html` | 页面结构（词表 / 闪卡 / 测验三个视图） |
| `style.css` | 样式（深色主题，响应式） |
| `app.js` | 全部交互逻辑与本地进度存储 |
| `words.js` | 词表数据（单词、音标、释义、例句、主题） |

扩充词表只需往 `words.js` 的 `WORDS` 数组里按相同格式添加条目。

## 维护 Maintainer

Hang Yu ([@janandanaei57631-netizen](https://github.com/janandanaei57631-netizen)) —
主要维护者，负责词表、功能与发布。欢迎提 Issue 和 Pull Request。

## License

[MIT](LICENSE)
