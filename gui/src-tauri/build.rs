fn main() {
    println!("cargo:rerun-if-changed=icons/make.cjs");
    println!("cargo:rerun-if-changed=../src");
    let icon = std::process::Command::new("node")
        .arg("icons/make.cjs")
        .status()
        .expect("Node.js is required to build the desktop client");
    assert!(icon.success(), "Could not generate the window icon");
    tauri_build::build()
}
