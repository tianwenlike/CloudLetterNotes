use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize)]
pub struct Folder {
    pub id: i64,
    pub name: String,
    pub parent_id: Option<i64>,
    pub sort_order: i64,
    pub note_count: i64,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct NoteSummary {
    pub id: i64,
    pub folder_id: Option<i64>,
    pub folder_name: Option<String>,
    pub title: String,
    pub preview: String,
    pub is_starred: bool,
    pub is_trashed: bool,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct Note {
    pub id: i64,
    pub folder_id: Option<i64>,
    pub folder_name: Option<String>,
    pub title: String,
    pub content: String,
    pub content_text: String,
    pub is_starred: bool,
    pub is_trashed: bool,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct SearchHit {
    pub id: i64,
    pub folder_id: Option<i64>,
    pub folder_name: Option<String>,
    pub title: String,
    /// 纯文本摘要，命中词两侧用 \u{1} 和 \u{2} 包裹，前端据此高亮。
    pub snippet: String,
    pub is_starred: bool,
    pub updated_at: String,
}

#[derive(Debug, Default, Serialize)]
pub struct Stats {
    pub total: i64,
    pub starred: i64,
    pub trash: i64,
}

#[derive(Debug, Deserialize)]
pub struct CreateFolder {
    pub name: String,
    pub parent_id: Option<i64>,
}

#[derive(Debug, Deserialize)]
pub struct RenameFolder {
    pub name: String,
}

#[derive(Debug, Deserialize)]
pub struct CreateNote {
    pub folder_id: Option<i64>,
    pub title: Option<String>,
    pub content: Option<String>,
    pub content_text: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct SaveNote {
    pub title: String,
    pub content: String,
    pub content_text: String,
    pub folder_id: Option<i64>,
}

#[derive(Debug, Deserialize)]
pub struct BoolValue {
    pub value: bool,
}

#[derive(Debug, Deserialize)]
pub struct MoveNote {
    pub folder_id: Option<i64>,
}

#[derive(Debug, Deserialize)]
pub struct SearchQuery {
    pub q: String,
    pub folder_id: Option<i64>,
}
