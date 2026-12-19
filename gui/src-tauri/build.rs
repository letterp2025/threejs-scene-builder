fn main() {
    println!("cargo:rerun-if-changed=icons/make.cjs");
    println!("cargo:rerun-if-changed=../src");
    println!("cargo:rerun-if-changed=../build.mjs");
    println!("cargo:rerun-if-changed=../../cli/browser");
    println!("cargo:rerun-if-changed=../../cli/obj-loader.js");
    println!("cargo:rerun-if-changed=../../node_modules/three/examples/jsm/loaders/OBJLoader.js");
    println!("cargo:rerun-if-changed=../../node_modules/three/build/three.module.js");
    let frontend = std::process::Command::new("node")
        .arg("../build.mjs")
        .status()
        .expect("Node.js is required to build the desktop client");
    assert!(
        frontend.success(),
        "Could not assemble the desktop frontend"
    );
    let icon = std::process::Command::new("node")
        .arg("icons/make.cjs")
        .status()
        .expect("Node.js is required to build the desktop client");
    assert!(icon.success(), "Could not generate the window icon");
    tauri_build::build()
}
