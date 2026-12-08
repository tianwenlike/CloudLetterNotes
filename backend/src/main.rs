use std::path::PathBuf;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    let mut port: u16 = std::env::var("YUNJIAN_PORT")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(37821);
    let mut data_dir: Option<PathBuf> = None;

    let args: Vec<String> = std::env::args().skip(1).collect();
    let mut i = 0;
    while i < args.len() {
        match args[i].as_str() {
            "--port" | "-p" => {
                if let Some(value) = args.get(i + 1) {
                    port = value
                        .parse()
                        .map_err(|_| anyhow::anyhow!("端口号无效: {value}"))?;
                    i += 1;
                }
            }
            "--data-dir" => {
                if let Some(value) = args.get(i + 1) {
                    data_dir = Some(PathBuf::from(value));
                    i += 1;
                }
            }
            "--help" | "-h" => {
                println!(
                    "云笺后端\n\n用法: yunjian-server [--port 37821] [--data-dir DIR]\n环境变量: YUNJIAN_PORT, YUNJIAN_DATA_DIR"
                );
                return Ok(());
            }
            _ => {}
        }
        i += 1;
    }

    yunjian_backend::server::serve(port, data_dir).await
}
