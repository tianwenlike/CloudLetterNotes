# 云笺（YunJian）

一款本地优先的 Windows 桌面笔记应用：文字、链接和图片全部保存在本机，不需要账号，断网也能使用。

界面为三栏布局：文件夹 / 笔记列表 / 富文本编辑器，支持多级目录、中文全文搜索、收藏、回收站和图片粘贴上传。

## 技术栈

| 层次 | 技术 |
| --- | --- |
| 桌面外壳 | Tauri 2（WebView2） |
| 后端 | Rust、axum 0.8、tokio |
| 数据库 | SQLite（rusqlite bundled，WAL 模式） |
| 前端 | React 18、TypeScript、Vite 6、TipTap 2、lucide-react |

后端是一个监听 `127.0.0.1` 的本地 HTTP 服务，同时把前端构建产物内嵌进可执行文件。桌面版启动时先拉起后端（随机空闲端口），再用 Tauri 窗口加载该地址。不使用 Tauri IPC，因此也可以直接用浏览器访问后端做调试。

## 功能

- **本地存储**：数据目录默认 `%APPDATA%\YunJian`，数据库 `yunjian.db`，图片在 `attachments/`。
- **富文本**：标题、加粗/斜体/下划线/删除线、高亮、列表、任务清单、引用、代码块、分割线、链接、图片。
- **图片**：点击工具栏插入、粘贴或拖拽图片，自动上传到本地附件目录（png/jpg/gif/webp/bmp，单张 ≤ 20MB）。
- **全文搜索**：标题与正文子串匹配，中文可直接搜索，结果高亮命中词，标题命中优先。
- **多级文件夹**：新建、重命名、删除文件夹；笔记可拖拽或通过下拉框移动到文件夹。
- **收藏 / 回收站**：软删除、恢复、永久删除、清空回收站；删除文件夹时其中笔记进入回收站。
- **自动保存**：停止输入约 0.7 秒后保存，切换笔记或关闭窗口时也会尝试落盘；`Ctrl+S` 手动保存。

## 目录结构

```
backend/            Rust HTTP 服务与 SQLite 数据层
  src/db.rs         表结构、种子数据、全部 CRUD 与搜索
  src/routes.rs     axum 路由、附件上传、内嵌静态资源
  src/server.rs     数据目录解析、后台启动（供桌面端调用）
frontend/           React + TypeScript 前端
  src/components/   侧栏、笔记列表、编辑器、对话框
src-tauri/          Tauri 2 桌面外壳
scripts/            开发 / 构建 / 启动脚本
```

## 开发

环境要求：Rust（MSVC 或 GNU 工具链均可；本机使用 `x86_64-pc-windows-gnu` + MinGW-w64）、Node.js 20+、WebView2 运行时。

```powershell
# 1. 安装前端依赖
cd frontend
npm install

# 2. 启动开发环境（后端 37821 + Vite 5173）
cd ..
powershell -ExecutionPolicy Bypass -File scripts/dev.ps1
```

浏览器打开 `http://localhost:5173`。Vite 会把 `/api` 代理到 `http://127.0.0.1:37821`。

单独启动后端：

```powershell
cd backend
cargo run -- --port 37821
```

## 构建桌面版

```powershell
powershell -ExecutionPolicy Bypass -File scripts/build.ps1
```

脚本会构建前端、后端和 Tauri 桌面程序，并把可运行文件放到 `dist/`：

```
dist/云笺.exe
dist/WebView2Loader.dll
```

双击 `dist/云笺.exe` 即可启动。也可以直接运行 `scripts/run.ps1`。

> 桌面程序需要同目录下的 `WebView2Loader.dll`（构建脚本会自动复制），系统还需安装 WebView2 运行时（Windows 10/11 通常已自带）。

## 数据与配置

| 配置 | 说明 |
| --- | --- |
| `%APPDATA%\YunJian\yunjian.db` | SQLite 数据库 |
| `%APPDATA%\YunJian\attachments\` | 图片附件（UUID 文件名） |
| `YUNJIAN_DATA_DIR` | 覆盖数据目录 |
| `YUNJIAN_PORT` | 覆盖后端端口（默认 37821） |
| `--data-dir DIR` | 命令行覆盖数据目录 |
| `--port PORT` | 命令行覆盖端口 |

备份时复制整个 `%APPDATA%\YunJian` 目录即可。数据库开启了 WAL，复制前建议先退出应用。

## 主要 API

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 健康检查与数据目录 |
| GET/POST | `/api/folders` | 文件夹列表（含计数）/ 新建 |
| PATCH/DELETE | `/api/folders/{id}` | 重命名 / 删除（笔记进回收站） |
| GET/POST | `/api/notes` | 笔记列表（`view=all\|folder\|starred\|trash`）/ 新建 |
| GET/PUT/DELETE | `/api/notes/{id}` | 读取 / 保存 / 永久删除 |
| POST | `/api/notes/{id}/star` | 收藏状态 |
| POST | `/api/notes/{id}/trash` | 移入或移出回收站 |
| POST | `/api/notes/{id}/move` | 移动到文件夹 |
| GET | `/api/search?q=关键词` | 全文搜索（`\u0001`/`\u0002` 包裹命中词） |
| DELETE | `/api/trash` | 清空回收站 |
| POST | `/api/attachments` | multipart 上传图片 |
| GET | `/api/attachments/{name}` | 读取图片 |

## 快捷键

| 快捷键 | 功能 |
| --- | --- |
| `Ctrl+N` | 新建笔记 |
| `Ctrl+K` | 聚焦搜索框 |
| `Ctrl+S` | 立即保存当前笔记 |
| `Esc` | 关闭对话框 / 清空搜索框 |


## 打包命令
cargo build --release
