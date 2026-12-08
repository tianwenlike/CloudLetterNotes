use crate::error::{AppError, AppResult};
use crate::models::{Folder, Note, NoteSummary, SearchHit, Stats};
use chrono::{Duration, Utc};
use rusqlite::types::Value;
use rusqlite::{params, params_from_iter, Connection, OptionalExtension, Row};
use std::path::Path;

const SCHEMA: &str = r#"
CREATE TABLE IF NOT EXISTS meta (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS folders (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT NOT NULL,
    parent_id  INTEGER REFERENCES folders(id) ON DELETE CASCADE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notes (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    folder_id    INTEGER REFERENCES folders(id) ON DELETE SET NULL,
    title        TEXT NOT NULL DEFAULT '',
    content      TEXT NOT NULL DEFAULT '',
    content_text TEXT NOT NULL DEFAULT '',
    is_starred   INTEGER NOT NULL DEFAULT 0,
    is_trashed   INTEGER NOT NULL DEFAULT 0,
    created_at   TEXT NOT NULL,
    updated_at   TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_notes_folder  ON notes(folder_id);
CREATE INDEX IF NOT EXISTS idx_notes_updated ON notes(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_notes_trashed ON notes(is_trashed);
CREATE INDEX IF NOT EXISTS idx_folders_parent ON folders(parent_id);
"#;

pub fn now_string() -> String {
    Utc::now().format("%Y-%m-%dT%H:%M:%S%.3fZ").to_string()
}

fn ts_minus_minutes(minutes: i64) -> String {
    (Utc::now() - Duration::minutes(minutes))
        .format("%Y-%m-%dT%H:%M:%S%.3fZ")
        .to_string()
}

pub fn init_db(path: &Path) -> anyhow::Result<Connection> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let mut conn = Connection::open(path)?;
    conn.execute_batch(
        "PRAGMA journal_mode = WAL;
         PRAGMA foreign_keys = ON;
         PRAGMA synchronous = NORMAL;
         PRAGMA busy_timeout = 5000;",
    )?;
    conn.execute_batch(SCHEMA)?;
    seed_if_needed(&mut conn)?;
    Ok(conn)
}

fn seed_if_needed(conn: &mut Connection) -> anyhow::Result<()> {
    let seeded: Option<String> = conn
        .query_row("SELECT value FROM meta WHERE key = 'seeded'", [], |r| r.get(0))
        .optional()?;
    if seeded.is_some() {
        return Ok(());
    }

    let folder_count: i64 = conn.query_row("SELECT COUNT(*) FROM folders", [], |r| r.get(0))?;
    let note_count: i64 = conn.query_row("SELECT COUNT(*) FROM notes", [], |r| r.get(0))?;

    if folder_count == 0 && note_count == 0 {
        let now = now_string();
        let tx = conn.transaction()?;

        let work_id = insert_folder_tx(&tx, "工作", None, 0, &now)?;
        let study_id = insert_folder_tx(&tx, "学习", None, 1, &now)?;
        let life_id = insert_folder_tx(&tx, "生活", None, 2, &now)?;
        insert_folder_tx(&tx, "Rust 笔记", Some(study_id), 0, &now)?;

        let welcome_text = "欢迎使用云笺\n这是一款本地优先的桌面笔记应用：文字、链接和图片都保存在你的电脑上。\n核心功能\n富文本：标题、加粗、列表、引用、代码块、链接与图片\n搜索：在左侧搜索框输入关键词，支持中文全文搜索\n文件夹：创建多层文件夹，笔记可以拖入文件夹\n图片会保存在哪里？\n直接粘贴或拖拽图片，图片会写入本地附件目录，笔记中只保留本地地址。断网也能正常查看。\n数据保存在 %APPDATA%\\YunJian（数据库 yunjian.db + attachments 文件夹）。";

        let welcome_html = r#"<h1>欢迎使用云笺 <span style="color:#b9b3a8">☁️</span></h1><p>这是一款<strong>本地优先</strong>的桌面笔记应用：文字、链接和图片都保存在你的电脑上，不需要登录，也不依赖网络。</p><h2>核心功能</h2><ul><li><p>富文本：标题、加粗、列表、引用、代码块、链接与图片</p></li><li><p>搜索：在左侧搜索框输入关键词，支持中文全文搜索</p></li><li><p>文件夹：创建多层文件夹，笔记可以拖入文件夹</p></li></ul><blockquote><p>快捷键：<strong>Ctrl + N</strong> 新建笔记，<strong>Ctrl + K</strong> 搜索，<strong>Ctrl + S</strong> 保存。</p></blockquote><h2>图片会保存在哪里？</h2><p>直接粘贴或拖拽图片，图片会写入本地附件目录，笔记中只保留本地地址。断网也能正常查看。</p><p>数据保存在 <code>%APPDATA%\YunJian</code>（数据库 <code>yunjian.db</code> + <code>attachments</code> 文件夹）。你可以随时复制这个目录做备份。</p>"#;

        let todo_html = r#"<h2>本周待办</h2><ul data-type="taskList"><li data-type="taskItem" data-checked="false"><p>整理项目需求文档</p></li><li data-type="taskItem" data-checked="true"><p>完成数据库表结构设计</p></li><li data-type="taskItem" data-checked="false"><p>给搜索功能补上中文分词测试</p></li><li data-type="taskItem" data-checked="false"><p>周五前提交桌面端构建产物</p></li></ul><p>相关链接：<a href="https://www.rust-lang.org/">Rust 官网</a>、<a href="https://sqlite.org/">SQLite 官网</a></p>"#;

        let rust_html = r#"<h2>为什么选择 Rust + SQLite</h2><p>没有常驻服务、没有账号体系，一个可执行文件就能管理全部笔记数据。</p><h3>关键点</h3><ol><li><p>SQLite 单文件存储，备份就是复制文件；</p></li><li><p>Rust 负责 API 与文件读写，前端只关心交互；</p></li><li><p>图片以 UUID 命名放在 attachments 目录，避免路径注入。</p></li></ol><pre><code>SELECT title, updated_at
FROM notes
WHERE is_trashed = 0
ORDER BY updated_at DESC;</code></pre><p>更多内容可以记录在这里。</p>"#;

        insert_note_tx(
            &tx,
            Some(work_id),
            "本周工作清单",
            todo_html,
            "本周待办 整理项目需求文档 完成数据库表结构设计 给搜索功能补上中文分词测试 周五前提交桌面端构建产物 相关链接 Rust 官网 SQLite 官网",
            false,
            &ts_minus_minutes(30),
            &ts_minus_minutes(5),
        )?;
        insert_note_tx(
            &tx,
            Some(study_id),
            "Rust + SQLite 本地笔记实践",
            rust_html,
            "为什么选择 Rust + SQLite 没有常驻服务、没有账号体系，一个可执行文件就能管理全部笔记数据。关键点 SQLite 单文件存储，备份就是复制文件；Rust 负责 API 与文件读写，前端只关心交互；图片以 UUID 命名放在 attachments 目录，避免路径注入。",
            true,
            &ts_minus_minutes(60 * 20),
            &ts_minus_minutes(60),
        )?;
        insert_note_tx(
            &tx,
            Some(life_id),
            "欢迎使用云笺",
            welcome_html,
            welcome_text,
            false,
            &ts_minus_minutes(60 * 24),
            &ts_minus_minutes(5),
        )?;

        tx.execute("INSERT INTO meta(key, value) VALUES('seeded', '1')", [])?;
        tx.commit()?;
    } else {
        conn.execute("INSERT INTO meta(key, value) VALUES('seeded', '1')", [])?;
    }

    Ok(())
}

fn insert_folder_tx(
    conn: &Connection,
    name: &str,
    parent_id: Option<i64>,
    sort_order: i64,
    now: &str,
) -> rusqlite::Result<i64> {
    conn.execute(
        "INSERT INTO folders(name, parent_id, sort_order, created_at, updated_at)
         VALUES(?1, ?2, ?3, ?4, ?4)",
        params![name, parent_id, sort_order, now],
    )?;
    Ok(conn.last_insert_rowid())
}

#[allow(clippy::too_many_arguments)]
fn insert_note_tx(
    conn: &Connection,
    folder_id: Option<i64>,
    title: &str,
    content: &str,
    content_text: &str,
    star: bool,
    created_at: &str,
    updated_at: &str,
) -> rusqlite::Result<i64> {
    conn.execute(
        "INSERT INTO notes(folder_id, title, content, content_text, is_starred, is_trashed, created_at, updated_at)
         VALUES(?1, ?2, ?3, ?4, ?5, 0, ?6, ?7)",
        params![folder_id, title, content, content_text, star as i64, created_at, updated_at],
    )?;
    Ok(conn.last_insert_rowid())
}

fn map_folder(row: &Row<'_>) -> rusqlite::Result<Folder> {
    Ok(Folder {
        id: row.get(0)?,
        name: row.get(1)?,
        parent_id: row.get(2)?,
        sort_order: row.get(3)?,
        note_count: row.get(4)?,
        created_at: row.get(5)?,
        updated_at: row.get(6)?,
    })
}

fn map_summary(row: &Row<'_>) -> rusqlite::Result<NoteSummary> {
    let preview_raw: Option<String> = row.get(4)?;
    Ok(NoteSummary {
        id: row.get(0)?,
        folder_id: row.get(1)?,
        folder_name: row.get(2)?,
        title: row.get(3)?,
        preview: preview_text(preview_raw.as_deref().unwrap_or_default(), 120),
        is_starred: row.get::<_, i64>(5)? != 0,
        is_trashed: row.get::<_, i64>(6)? != 0,
        created_at: row.get(7)?,
        updated_at: row.get(8)?,
    })
}

fn map_note(row: &Row<'_>) -> rusqlite::Result<Note> {
    Ok(Note {
        id: row.get(0)?,
        folder_id: row.get(1)?,
        folder_name: row.get(2)?,
        title: row.get(3)?,
        content: row.get(4)?,
        content_text: row.get(5)?,
        is_starred: row.get::<_, i64>(6)? != 0,
        is_trashed: row.get::<_, i64>(7)? != 0,
        created_at: row.get(8)?,
        updated_at: row.get(9)?,
    })
}

pub fn preview_text(text: &str, max_chars: usize) -> String {
    let collapsed = text.split_whitespace().collect::<Vec<_>>().join(" ");
    let chars: Vec<char> = collapsed.chars().collect();
    if chars.len() > max_chars {
        let mut out: String = chars[..max_chars].iter().collect();
        out.push('…');
        out
    } else {
        collapsed
    }
}

fn validate_folder_name(name: &str) -> AppResult<String> {
    let name = name.trim();
    if name.is_empty() {
        return Err(AppError::BadRequest("文件夹名称不能为空".into()));
    }
    if name.chars().count() > 80 {
        return Err(AppError::BadRequest("文件夹名称不能超过 80 个字符".into()));
    }
    Ok(name.to_string())
}

fn ensure_folder_exists(conn: &Connection, folder_id: Option<i64>) -> AppResult<()> {
    if let Some(id) = folder_id {
        let exists: bool = conn.query_row(
            "SELECT EXISTS(SELECT 1 FROM folders WHERE id = ?1)",
            [id],
            |r| r.get(0),
        )?;
        if !exists {
            return Err(AppError::BadRequest("目标文件夹不存在".into()));
        }
    }
    Ok(())
}

pub fn list_folders(conn: &Connection) -> AppResult<Vec<Folder>> {
    let mut stmt = conn.prepare(
        "SELECT f.id, f.name, f.parent_id, f.sort_order,
                (SELECT COUNT(*) FROM notes n WHERE n.folder_id = f.id AND n.is_trashed = 0) AS note_count,
                f.created_at, f.updated_at
         FROM folders f
         ORDER BY f.sort_order ASC, f.id ASC",
    )?;
    let folders = stmt
        .query_map([], map_folder)?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    Ok(folders)
}

pub fn get_stats(conn: &Connection) -> AppResult<Stats> {
    let total = conn.query_row(
        "SELECT COUNT(*) FROM notes WHERE is_trashed = 0",
        [],
        |r| r.get(0),
    )?;
    let starred = conn.query_row(
        "SELECT COUNT(*) FROM notes WHERE is_trashed = 0 AND is_starred = 1",
        [],
        |r| r.get(0),
    )?;
    let trash = conn.query_row(
        "SELECT COUNT(*) FROM notes WHERE is_trashed = 1",
        [],
        |r| r.get(0),
    )?;
    Ok(Stats {
        total,
        starred,
        trash,
    })
}

fn get_folder(conn: &Connection, id: i64) -> AppResult<Folder> {
    let folder = conn
        .query_row(
            "SELECT f.id, f.name, f.parent_id, f.sort_order,
                    (SELECT COUNT(*) FROM notes n WHERE n.folder_id = f.id AND n.is_trashed = 0) AS note_count,
                    f.created_at, f.updated_at
             FROM folders f WHERE f.id = ?1",
            [id],
            map_folder,
        )
        .optional()?
        .ok_or(AppError::NotFound)?;
    Ok(folder)
}

pub fn create_folder(conn: &Connection, name: &str, parent_id: Option<i64>) -> AppResult<Folder> {
    let name = validate_folder_name(name)?;
    ensure_folder_exists(conn, parent_id)?;
    let now = now_string();
    let sort_order: i64 = conn.query_row(
        "SELECT COALESCE(MAX(sort_order) + 1, 0) FROM folders WHERE parent_id IS ?1",
        [parent_id],
        |r| r.get(0),
    )?;
    conn.execute(
        "INSERT INTO folders(name, parent_id, sort_order, created_at, updated_at)
         VALUES(?1, ?2, ?3, ?4, ?4)",
        params![name, parent_id, sort_order, now],
    )?;
    get_folder(conn, conn.last_insert_rowid())
}

pub fn rename_folder(conn: &Connection, id: i64, name: &str) -> AppResult<Folder> {
    let name = validate_folder_name(name)?;
    let changed = conn.execute(
        "UPDATE folders SET name = ?1, updated_at = ?2 WHERE id = ?3",
        params![name, now_string(), id],
    )?;
    if changed == 0 {
        return Err(AppError::NotFound);
    }
    get_folder(conn, id)
}

/// 删除文件夹（含子文件夹）。内部的笔记移动到回收站。
pub fn delete_folder(conn: &Connection, id: i64) -> AppResult<i64> {
    let mut stmt = conn.prepare(
        "WITH RECURSIVE sub(id) AS (
            SELECT id FROM folders WHERE id = ?1
            UNION ALL
            SELECT f.id FROM folders f JOIN sub s ON f.parent_id = s.id
         )
         SELECT id FROM sub",
    )?;
    let ids: Vec<i64> = stmt
        .query_map([id], |r| r.get(0))?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    if ids.is_empty() {
        return Err(AppError::NotFound);
    }

    let placeholders = std::iter::repeat("?")
        .take(ids.len())
        .collect::<Vec<_>>()
        .join(",");
    let mut values: Vec<Value> = vec![Value::Text(now_string())];
    values.extend(ids.iter().map(|id| Value::Integer(*id)));
    let changed = conn.execute(
        &format!(
            "UPDATE notes SET is_trashed = 1, updated_at = ? WHERE is_trashed = 0 AND folder_id IN ({placeholders})"
        ),
        params_from_iter(values.iter()),
    )?;

    conn.execute("DELETE FROM folders WHERE id = ?1", [id])?;
    Ok(changed as i64)
}

pub fn list_notes(
    conn: &Connection,
    view: &str,
    folder_id: Option<i64>,
    limit: i64,
    offset: i64,
) -> AppResult<(Vec<NoteSummary>, i64)> {
    let mut where_sql = String::from("n.is_trashed = 0");
    let mut values: Vec<Value> = Vec::new();

    match view {
        "starred" => where_sql.push_str(" AND n.is_starred = 1"),
        "trash" => where_sql = String::from("n.is_trashed = 1"),
        _ => {}
    };
    if let Some(folder_id) = folder_id {
        where_sql.push_str(" AND n.folder_id = ?");
        values.push(Value::Integer(folder_id));
    }

    let total: i64 = conn.query_row(
        &format!("SELECT COUNT(*) FROM notes n WHERE {where_sql}"),
        params_from_iter(values.iter()),
        |r| r.get(0),
    )?;

    let sql = format!(
        "SELECT n.id, n.folder_id, f.name AS folder_name, n.title,
                substr(n.content_text, 1, 500) AS preview_raw,
                n.is_starred, n.is_trashed, n.created_at, n.updated_at
         FROM notes n
         LEFT JOIN folders f ON f.id = n.folder_id
         WHERE {where_sql}
         ORDER BY n.updated_at DESC
         LIMIT {limit} OFFSET {offset}"
    );
    let mut stmt = conn.prepare(&sql)?;
    let notes = stmt
        .query_map(params_from_iter(values.iter()), map_summary)?
        .collect::<rusqlite::Result<Vec<_>>>()?;

    Ok((notes, total))
}

pub fn get_note(conn: &Connection, id: i64) -> AppResult<Note> {
    let note = conn
        .query_row(
            "SELECT n.id, n.folder_id, f.name, n.title, n.content, n.content_text,
                    n.is_starred, n.is_trashed, n.created_at, n.updated_at
             FROM notes n LEFT JOIN folders f ON f.id = n.folder_id
             WHERE n.id = ?1",
            [id],
            map_note,
        )
        .optional()?
        .ok_or(AppError::NotFound)?;
    Ok(note)
}

pub fn create_note(
    conn: &Connection,
    folder_id: Option<i64>,
    title: Option<String>,
    content: Option<String>,
    content_text: Option<String>,
) -> AppResult<Note> {
    ensure_folder_exists(conn, folder_id)?;
    let now = now_string();
    conn.execute(
        "INSERT INTO notes(folder_id, title, content, content_text, is_starred, is_trashed, created_at, updated_at)
         VALUES(?1, ?2, ?3, ?4, 0, 0, ?5, ?5)",
        params![
            folder_id,
            title.unwrap_or_default(),
            content.unwrap_or_default(),
            content_text.unwrap_or_default(),
            now
        ],
    )?;
    get_note(conn, conn.last_insert_rowid())
}

pub fn save_note(
    conn: &Connection,
    id: i64,
    title: &str,
    content: &str,
    content_text: &str,
    folder_id: Option<i64>,
) -> AppResult<Note> {
    ensure_folder_exists(conn, folder_id)?;
    let changed = conn.execute(
        "UPDATE notes
         SET title = ?1, content = ?2, content_text = ?3, folder_id = ?4, updated_at = ?5
         WHERE id = ?6",
        params![title, content, content_text, folder_id, now_string(), id],
    )?;
    if changed == 0 {
        return Err(AppError::NotFound);
    }
    get_note(conn, id)
}

pub fn set_starred(conn: &Connection, id: i64, value: bool) -> AppResult<Note> {
    let changed = conn.execute(
        "UPDATE notes SET is_starred = ?1 WHERE id = ?2",
        params![value as i64, id],
    )?;
    if changed == 0 {
        return Err(AppError::NotFound);
    }
    get_note(conn, id)
}

pub fn set_trashed(conn: &Connection, id: i64, value: bool) -> AppResult<Note> {
    let changed = conn.execute(
        "UPDATE notes SET is_trashed = ?1, updated_at = ?2 WHERE id = ?3",
        params![value as i64, now_string(), id],
    )?;
    if changed == 0 {
        return Err(AppError::NotFound);
    }
    get_note(conn, id)
}

pub fn move_note(conn: &Connection, id: i64, folder_id: Option<i64>) -> AppResult<Note> {
    ensure_folder_exists(conn, folder_id)?;
    let changed = conn.execute(
        "UPDATE notes SET folder_id = ?1, updated_at = ?2 WHERE id = ?3",
        params![folder_id, now_string(), id],
    )?;
    if changed == 0 {
        return Err(AppError::NotFound);
    }
    get_note(conn, id)
}

pub fn delete_note(conn: &Connection, id: i64) -> AppResult<()> {
    let changed = conn.execute("DELETE FROM notes WHERE id = ?1", [id])?;
    if changed == 0 {
        return Err(AppError::NotFound);
    }
    Ok(())
}

pub fn empty_trash(conn: &Connection) -> AppResult<i64> {
    let changed = conn.execute("DELETE FROM notes WHERE is_trashed = 1", [])?;
    Ok(changed as i64)
}

fn escape_like(input: &str) -> String {
    input
        .replace('\\', "\\\\")
        .replace('%', "\\%")
        .replace('_', "\\_")
}

fn find_chars(haystack: &[char], needle: &[char]) -> Option<usize> {
    if needle.is_empty() || needle.len() > haystack.len() {
        return None;
    }
    haystack.windows(needle.len()).position(|w| w == needle)
}

fn make_snippet(text: &str, query: &str) -> Option<String> {
    let chars: Vec<char> = text.chars().collect();
    if chars.is_empty() {
        return None;
    }
    let lowered: Vec<char> = chars
        .iter()
        .map(|c| c.to_lowercase().next().unwrap_or(*c))
        .collect();
    let needle: Vec<char> = query
        .chars()
        .map(|c| c.to_lowercase().next().unwrap_or(c))
        .collect();
    let pos = find_chars(&lowered, &needle)?;
    let start = pos.saturating_sub(36);
    let end = (pos + needle.len() + 80).min(chars.len());

    let mut out = String::new();
    if start > 0 {
        out.push('…');
    }
    out.extend(chars[start..pos].iter());
    out.push('\u{1}');
    out.extend(chars[pos..pos + needle.len()].iter());
    out.push('\u{2}');
    out.extend(chars[pos + needle.len()..end].iter());
    if end < chars.len() {
        out.push('…');
    }

    Some(
        out.replace('\n', " ")
            .replace('\r', " ")
            .replace('\t', " "),
    )
}

pub fn search_notes(
    conn: &Connection,
    query: &str,
    folder_id: Option<i64>,
) -> AppResult<Vec<SearchHit>> {
    let query = query.trim();
    if query.is_empty() {
        return Ok(Vec::new());
    }
    let pattern = format!("%{}%", escape_like(query));

    let mut sql = String::from(
        "SELECT n.id, n.folder_id, f.name AS folder_name, n.title, n.content_text,
                n.is_starred, n.updated_at
         FROM notes n
         LEFT JOIN folders f ON f.id = n.folder_id
         WHERE n.is_trashed = 0
           AND (n.title LIKE ? ESCAPE '\\' OR n.content_text LIKE ? ESCAPE '\\')",
    );
    let mut values: Vec<Value> = vec![
        Value::Text(pattern.clone()),
        Value::Text(pattern.clone()),
    ];
    if let Some(folder_id) = folder_id {
        sql.push_str(" AND n.folder_id = ?");
        values.push(Value::Integer(folder_id));
    }
    sql.push_str(
        " ORDER BY CASE WHEN n.title LIKE ? ESCAPE '\\' THEN 0 ELSE 1 END,
                    n.updated_at DESC
          LIMIT 100",
    );
    values.push(Value::Text(pattern));

    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(params_from_iter(values.iter()), |row| {
        Ok((
            row.get::<_, i64>(0)?,
            row.get::<_, Option<i64>>(1)?,
            row.get::<_, Option<String>>(2)?,
            row.get::<_, String>(3)?,
            row.get::<_, String>(4)?,
            row.get::<_, i64>(5)?,
            row.get::<_, String>(6)?,
        ))
    })?;

    let mut hits = Vec::new();
    for row in rows {
        let (id, folder_id, folder_name, title, content_text, is_starred, updated_at) = row?;
        let snippet = make_snippet(&content_text, query)
            .unwrap_or_else(|| preview_text(&content_text, 110));
        hits.push(SearchHit {
            id,
            folder_id,
            folder_name,
            title,
            snippet,
            is_starred: is_starred != 0,
            updated_at,
        });
    }
    Ok(hits)
}
