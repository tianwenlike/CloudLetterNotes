use crate::db;
use crate::error::{AppError, AppResult};
use crate::models::{
    BoolValue, CreateFolder, CreateNote, MoveNote, Note, RenameFolder, SaveNote, SearchQuery,
};
use crate::server::AppState;
use axum::body::Body;
use axum::extract::{DefaultBodyLimit, Multipart, Path, Query, State};
use axum::http::{header, Method, StatusCode, Uri};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, patch, post};
use axum::{Json, Router};
use rust_embed::RustEmbed;
use serde::Deserialize;
use serde_json::{json, Value};
use std::sync::Arc;

const MAX_UPLOAD_BYTES: usize = 20 * 1024 * 1024;

#[derive(RustEmbed)]
#[folder = "../frontend/dist"]
struct Assets;

#[derive(Debug, Deserialize)]
struct ListNotesQuery {
    view: Option<String>,
    folder_id: Option<i64>,
    limit: Option<i64>,
    offset: Option<i64>,
}

pub fn router(state: Arc<AppState>) -> Router {
    let api = Router::new()
        .route("/api/health", get(health))
        .route("/api/folders", get(list_folders).post(create_folder))
        .route("/api/folders/{id}", patch(rename_folder).delete(delete_folder))
        .route("/api/notes", get(list_notes).post(create_note))
        .route(
            "/api/notes/{id}",
            get(get_note).put(save_note).delete(delete_note),
        )
        .route("/api/notes/{id}/star", post(set_starred))
        .route("/api/notes/{id}/trash", post(set_trashed))
        .route("/api/notes/{id}/move", post(move_note))
        .route("/api/search", get(search_notes))
        .route("/api/trash", axum::routing::delete(empty_trash))
        .route("/api/attachments", post(upload_attachment))
        .route("/api/attachments/{name}", get(get_attachment))
        .with_state(state);

    Router::new()
        .merge(api)
        .fallback(serve_static)
        .layer(DefaultBodyLimit::max(MAX_UPLOAD_BYTES + 8 * 1024 * 1024))
}

async fn health(State(state): State<Arc<AppState>>) -> Json<Value> {
    Json(json!({
        "ok": true,
        "name": "云笺",
        "version": env!("CARGO_PKG_VERSION"),
        "data_dir": state.data_dir.to_string_lossy(),
    }))
}

async fn list_folders(State(state): State<Arc<AppState>>) -> AppResult<Json<Value>> {
    let conn = state.conn();
    let folders = db::list_folders(&conn)?;
    let stats = db::get_stats(&conn)?;
    Ok(Json(json!({ "folders": folders, "stats": stats })))
}

async fn create_folder(
    State(state): State<Arc<AppState>>,
    Json(payload): Json<CreateFolder>,
) -> AppResult<Json<crate::models::Folder>> {
    let conn = state.conn();
    Ok(Json(db::create_folder(
        &conn,
        &payload.name,
        payload.parent_id,
    )?))
}

async fn rename_folder(
    State(state): State<Arc<AppState>>,
    Path(id): Path<i64>,
    Json(payload): Json<RenameFolder>,
) -> AppResult<Json<crate::models::Folder>> {
    let conn = state.conn();
    Ok(Json(db::rename_folder(&conn, id, &payload.name)?))
}

async fn delete_folder(
    State(state): State<Arc<AppState>>,
    Path(id): Path<i64>,
) -> AppResult<Json<Value>> {
    let conn = state.conn();
    let deleted_notes = db::delete_folder(&conn, id)?;
    Ok(Json(json!({ "ok": true, "deleted_notes": deleted_notes })))
}

async fn list_notes(
    State(state): State<Arc<AppState>>,
    Query(query): Query<ListNotesQuery>,
) -> AppResult<Json<Value>> {
    let view = query.view.as_deref().unwrap_or("all");
    if !matches!(view, "all" | "folder" | "starred" | "trash") {
        return Err(AppError::BadRequest("不支持的列表类型".into()));
    }
    let limit = query.limit.unwrap_or(500).clamp(1, 1000);
    let offset = query.offset.unwrap_or(0).max(0);

    let conn = state.conn();
    let (notes, total) = db::list_notes(&conn, view, query.folder_id, limit, offset)?;
    Ok(Json(json!({ "notes": notes, "total": total })))
}

async fn get_note(
    State(state): State<Arc<AppState>>,
    Path(id): Path<i64>,
) -> AppResult<Json<Note>> {
    let conn = state.conn();
    Ok(Json(db::get_note(&conn, id)?))
}

async fn create_note(
    State(state): State<Arc<AppState>>,
    Json(payload): Json<CreateNote>,
) -> AppResult<Json<Note>> {
    let conn = state.conn();
    Ok(Json(db::create_note(
        &conn,
        payload.folder_id,
        payload.title,
        payload.content,
        payload.content_text,
    )?))
}

async fn save_note(
    State(state): State<Arc<AppState>>,
    Path(id): Path<i64>,
    Json(payload): Json<SaveNote>,
) -> AppResult<Json<Note>> {
    let conn = state.conn();
    Ok(Json(db::save_note(
        &conn,
        id,
        &payload.title,
        &payload.content,
        &payload.content_text,
        payload.folder_id,
    )?))
}

async fn set_starred(
    State(state): State<Arc<AppState>>,
    Path(id): Path<i64>,
    Json(payload): Json<BoolValue>,
) -> AppResult<Json<Note>> {
    let conn = state.conn();
    Ok(Json(db::set_starred(&conn, id, payload.value)?))
}

async fn set_trashed(
    State(state): State<Arc<AppState>>,
    Path(id): Path<i64>,
    Json(payload): Json<BoolValue>,
) -> AppResult<Json<Note>> {
    let conn = state.conn();
    Ok(Json(db::set_trashed(&conn, id, payload.value)?))
}

async fn move_note(
    State(state): State<Arc<AppState>>,
    Path(id): Path<i64>,
    Json(payload): Json<MoveNote>,
) -> AppResult<Json<Note>> {
    let conn = state.conn();
    Ok(Json(db::move_note(&conn, id, payload.folder_id)?))
}

async fn delete_note(
    State(state): State<Arc<AppState>>,
    Path(id): Path<i64>,
) -> AppResult<Json<Value>> {
    let conn = state.conn();
    db::delete_note(&conn, id)?;
    Ok(Json(json!({ "ok": true })))
}

async fn empty_trash(State(state): State<Arc<AppState>>) -> AppResult<Json<Value>> {
    let conn = state.conn();
    let deleted = db::empty_trash(&conn)?;
    Ok(Json(json!({ "ok": true, "deleted": deleted })))
}

async fn search_notes(
    State(state): State<Arc<AppState>>,
    Query(query): Query<SearchQuery>,
) -> AppResult<Json<Value>> {
    let conn = state.conn();
    let hits = db::search_notes(&conn, &query.q, query.folder_id)?;
    Ok(Json(json!({ "notes": hits })))
}

fn is_safe_attachment_name(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= 180
        && !name.starts_with('.')
        && !name.contains("..")
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
}

async fn upload_attachment(
    State(state): State<Arc<AppState>>,
    mut multipart: Multipart,
) -> AppResult<Json<Value>> {
    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|err| AppError::BadRequest(format!("无法读取上传内容: {err}")))?
    {
        if field.name() != Some("file") {
            continue;
        }

        let original_name = field.file_name().unwrap_or("image").to_string();
        let content_type = field.content_type().map(|v| v.to_string());
        let data = field
            .bytes()
            .await
            .map_err(|err| AppError::BadRequest(format!("无法读取图片数据: {err}")))?;

        if data.is_empty() {
            return Err(AppError::BadRequest("图片内容为空".into()));
        }
        if data.len() > MAX_UPLOAD_BYTES {
            return Err(AppError::BadRequest("图片不能超过 20MB".into()));
        }

        let ext = original_name
            .rsplit('.')
            .next()
            .map(|s| s.to_ascii_lowercase())
            .filter(|s| matches!(s.as_str(), "png" | "jpg" | "jpeg" | "gif" | "webp" | "bmp"))
            .or_else(|| {
                content_type.as_deref().and_then(|ct| match ct {
                    "image/png" => Some("png".to_string()),
                    "image/jpeg" => Some("jpg".to_string()),
                    "image/gif" => Some("gif".to_string()),
                    "image/webp" => Some("webp".to_string()),
                    "image/bmp" => Some("bmp".to_string()),
                    _ => None,
                })
            })
            .ok_or_else(|| {
                AppError::BadRequest("仅支持 png / jpg / gif / webp / bmp 图片".into())
            })?;

        let stored_name = format!("{}.{}", uuid::Uuid::new_v4(), ext);
        tokio::fs::write(state.uploads_dir.join(&stored_name), &data).await?;

        return Ok(Json(json!({
            "url": format!("/api/attachments/{stored_name}"),
            "name": original_name,
            "size": data.len(),
        })));
    }

    Err(AppError::BadRequest("没有找到上传文件".into()))
}

async fn get_attachment(
    State(state): State<Arc<AppState>>,
    Path(name): Path<String>,
) -> AppResult<Response> {
    if !is_safe_attachment_name(&name) {
        return Err(AppError::NotFound);
    }
    let bytes = tokio::fs::read(state.uploads_dir.join(&name))
        .await
        .map_err(|_| AppError::NotFound)?;
    let mime = mime_guess::from_path(&name).first_or_octet_stream();

    Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, mime.as_ref())
        .header(
            header::CACHE_CONTROL,
            "public, max-age=31536000, immutable",
        )
        .header(header::X_CONTENT_TYPE_OPTIONS, "nosniff")
        .body(Body::from(bytes))
        .map_err(|err| AppError::Internal(err.into()))
}

async fn serve_static(method: Method, uri: Uri) -> Response {
    if method != Method::GET && method != Method::HEAD {
        return StatusCode::METHOD_NOT_ALLOWED.into_response();
    }

    let raw_path = uri.path().trim_start_matches('/');
    let path = if raw_path.is_empty() {
        "index.html"
    } else {
        raw_path
    };

    let file = Assets::get(path).or_else(|| {
        if !path.contains('.') {
            Assets::get("index.html")
        } else {
            None
        }
    });

    match file {
        Some(content) => {
            let mime = mime_guess::from_path(path).first_or_octet_stream();
            let cache = if path.starts_with("assets/") {
                "public, max-age=31536000, immutable"
            } else {
                "no-cache"
            };
            let bytes = if method == Method::HEAD {
                Vec::new()
            } else {
                content.data.into_owned()
            };
            Response::builder()
                .status(StatusCode::OK)
                .header(header::CONTENT_TYPE, mime.as_ref())
                .header(header::CACHE_CONTROL, cache)
                .header(header::X_CONTENT_TYPE_OPTIONS, "nosniff")
                .body(Body::from(bytes))
                .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())
        }
        None => (
            StatusCode::NOT_FOUND,
            [(header::CONTENT_TYPE, "text/plain; charset=utf-8")],
            "未找到页面或资源。若这是首次运行，请先构建前端（npm run build）。",
        )
            .into_response(),
    }
}
