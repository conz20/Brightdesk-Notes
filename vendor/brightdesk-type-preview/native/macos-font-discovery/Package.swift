// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "BrightdeskMacOSFontDiscovery",
    platforms: [.macOS(.v10_15)],
    products: [
        .library(name: "BrightdeskFontDiscoveryCore", targets: ["BrightdeskFontDiscoveryCore"]),
        .executable(name: "brightdesk-font-discovery", targets: ["BrightdeskFontDiscovery"])
    ],
    targets: [
        .target(name: "BrightdeskFontDiscoveryCore", path: "Sources/BrightdeskFontDiscoveryCore"),
        .executableTarget(
            name: "BrightdeskFontDiscovery",
            dependencies: ["BrightdeskFontDiscoveryCore"],
            path: "Sources/BrightdeskFontDiscovery"
        ),
    ]
)
