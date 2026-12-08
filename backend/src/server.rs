use crate::db;
use crate::routes;
use rusqlite::Connection;
use std::net::SocketAddr;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard};

pub struct AppState {
    db: Mutex<Connection>,
    pub uploads_dir: PathBuf,
    pub data_dir: PathBuf,
}

impl AppState {
    pub fn new(data_dir: Option<PathBuf>) -> anyhow::Result<Self> {
        let data_dir = resolve_data_dir(data_dir);
        std::fs::create_dir_all(&data_dir)?;
        let uploads_dir = data_dir.join("attachments");
        std::fs::create_dir_all(&uploads_dir)?;

        let conn = db::init_db(&data_dir.join("yunjian.db"))?;
        Ok(Self {
            db: Mutex::new(conn),
            uploads_dir,
            data_dir,
        })
    }

    /// 锁获取到 poison 时直接恢复内部值，避免一次请求 panic 影响整个应用。
    pub fn conn(&self) -> MutexGuard<'_, Connection> {
        self.db.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

pub fn resolve_data_dir(explicit: Option<PathBuf>) -> PathBuf {
    if let Some(dir) = explicit {
        return dir;
    }
    if let Ok(dir) = std::env::var("YUNJIAN_DATA_DIR") {
        if !dir.trim().is_empty() {
            return PathBuf::from(dir);
        }
    }
    #[cfg(windows)]
    {
        if let Ok(appdata) = std::env::var("APPDATA") {
            return Path::new(&appdata).join("YunJian");
        }
    }
    dirs_fallback()
}

#[cfg(not(windows))]
fn dirs_fallback() -> PathBuf {
    if let Some(home) = std::env::var_os("HOME") {
        PathBuf::from(home).join(".local/share/YunJian")
    } else {
        PathBuf::from("yunjian-data")
    }
}

#[cfg(windows)]
fn dirs_fallback() -> PathBuf {
    std::env::temp_dir().join("YunJian")
}

fn init_tracing() {
    let filter = tracing_subscriber::EnvFilter::try_from_default_env()
        .unwrap_or_else(|_| "info,hyper=warn".into());
    let _ = tracing_subscriber::fmt()
        .with_env_filter(filter)
        .with_target(false)
        .try_init();
}

pub async fn serve(port: u16, data_dir: Option<PathBuf>) -> anyhow::Result<()> {
    init_tracing();
    let state = Arc::new(AppState::new(data_dir)?);
    let listener = tokio::net::TcpListener::bind(("127.0.0.1", port)).await?;
    let addr = listener.local_addr()?;
    println!("云笺后端已启动: http://{addr}");
    println!("数据目录: {}", state.data_dir.display());
    axum::serve(listener, routes::router(state)).await?;
    Ok(())
}

/// 为桌面端同步启动后端，立即返回监听地址。
pub fn spawn_background(
    port: u16,
    data_dir: Option<PathBuf>,
) -> anyhow::Result<(SocketAddr, Arc<AppState>)> {
    init_tracing();
    let state = Arc::new(AppState::new(data_dir)?);
    let listener = std::net::TcpListener::bind(("127.0.0.1", port))?;
    listener.set_nonblocking(true)?;
    let addr = listener.local_addr()?;
    let router = routes::router(state.clone());

    std::thread::Builder::new()
        .name("yunjian-http".into())
        .spawn(move || {
            let runtime = match tokio::runtime::Builder::new_multi_thread()
                .enable_all()
                .build()
            {
                Ok(runtime) => runtime,
                Err(err) => {
                    eprintln!("无法创建 Tokio 运行时: {err}");
                    return;
                }
            };
            runtime.block_on(async move {
                let listener = match tokio::net::TcpListener::from_std(listener) {
                    Ok(listener) => listener,
                    Err(err) => {
                        eprintln!("无法监听端口: {err}");
                        return;
                    }
                };
                if let Err(err) = axum::serve(listener, router).await {
                    eprintln!("后端服务异常退出: {err}");
                }
            });
        })?;

    Ok((addr, state))
}
