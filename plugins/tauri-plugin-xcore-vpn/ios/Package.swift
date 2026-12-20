// swift-tools-version:5.9
import PackageDescription

let package = Package(
    name: "tauri-plugin-xcore-vpn",
    platforms: [.macOS(.v10_13), .iOS(.v15)],
    products: [
        .library(
            name: "tauri-plugin-xcore-vpn",
            type: .static,
            targets: ["tauri-plugin-xcore-vpn"]
        )
    ],
    dependencies: [
        .package(name: "Tauri", path: "../.tauri/tauri-api")
    ],
    targets: [
        .target(
            name: "tauri-plugin-xcore-vpn",
            dependencies: [
                .byName(name: "Tauri")
            ],
            path: "Sources/XCoreVpnPlugin"
        )
    ]
)
