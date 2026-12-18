fn main() {
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") {
        let target = std::env::var("TARGET").unwrap();
        let server = format!("binaries/vitrina-server-{target}.exe");
        println!("cargo:rerun-if-changed={server}");
        println!("cargo:rustc-env=VITRINA_SERVER_FILE={server}");
    }
    tauri_build::build()
}
