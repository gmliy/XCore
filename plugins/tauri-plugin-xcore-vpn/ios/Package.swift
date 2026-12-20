// swift-tools-version:5.9
import PackageDescription

let package = Package(
    name: "XCoreVpnPlugin",
    platforms: [.iOS(.v15)],
    products: [
        .library(
            name: "XCoreVpnPlugin",
            type: .static,
            targets: ["XCoreVpnPlugin"]
        )
    ],
    dependencies: [
        .package(name: "Tauri", path: "../.tauri/tauri-api")
    ],
    targets: [
        .target(
            name: "XCoreVpnPlugin",
            dependencies: [
                .byName(name: "Tauri")
            ],
            path: "Sources/XCoreVpnPlugin"
        )
    ]
)
