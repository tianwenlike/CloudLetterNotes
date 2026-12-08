use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde_json::json;

#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("{0}")]
    BadRequest(String),
    #[error("资源不存在或已被删除")]
    NotFound,
    #[error("数据库错误: {0}")]
    Db(#[from] rusqlite::Error),
    #[error("文件读写失败: {0}")]
    Io(#[from] std::io::Error),
    #[error("{0}")]
    Internal(#[from] anyhow::Error),
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        let (status, message) = match &self {
            AppError::BadRequest(msg) => (StatusCode::BAD_REQUEST, msg.clone()),
            AppError::NotFound => (StatusCode::NOT_FOUND, "资源不存在或已被删除".to_string()),
            AppError::Db(err) => {
                if matches!(err, rusqlite::Error::QueryReturnedNoRows) {
                    (StatusCode::NOT_FOUND, "资源不存在或已被删除".to_string())
                } else {
                    tracing::error!("数据库错误: {err}");
                    (StatusCode::INTERNAL_SERVER_ERROR, format!("数据库错误: {err}"))
                }
            }
            AppError::Io(err) => {
                tracing::error!("文件读写失败: {err}");
                (StatusCode::INTERNAL_SERVER_ERROR, format!("文件读写失败: {err}"))
            }
            AppError::Internal(err) => {
                tracing::error!("内部错误: {err:#}");
                (StatusCode::INTERNAL_SERVER_ERROR, "服务器内部错误".to_string())
            }
        };

        (status, Json(json!({ "error": message }))).into_response()
    }
}

pub type AppResult<T> = Result<T, AppError>;
