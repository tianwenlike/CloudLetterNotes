#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{WebviewUrl, WebviewWindowBuilder};

fn main() {
    // 先启动本地 Rust 后端（随机空闲端口），再让桌面窗口加载它。
    let (addr, _state) = match yunjian_backend::spawn_background(0, None) {
        Ok(value) => value,
        Err(error) => {
            eprintln!("无法启动云笺后端: {error}");
            std::process::exit(1);
        }
    };

    let url = format!("http://{addr}");

    tauri::Builder::default()
        .setup(move |app| {
            let parsed: tauri::Url = url.parse().expect("本地服务地址无效");
            WebviewWindowBuilder::new(app, "main", WebviewUrl::External(parsed))
                .title("云笺")
                .inner_size(1280.0, 820.0)
                .min_inner_size(960.0, 600.0)
                .center()
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("云笺运行失败");
}
