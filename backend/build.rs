fn main() {
    // 前端产物通过 rust-embed 编译进后端；dist 变化时强制重新编译，避免嵌入旧页面。
    println!("cargo:rerun-if-changed=../frontend/dist");
}
