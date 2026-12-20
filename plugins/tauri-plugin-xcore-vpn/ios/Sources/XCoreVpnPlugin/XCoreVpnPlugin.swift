import Foundation
import NetworkExtension
import Tauri
import UIKit
import WebKit

private let appGroupIdentifier = "group.com.xcore.client"
private let tunnelBundleIdentifier = "com.xcore.client.PacketTunnel"

struct StartVpnArgs: Decodable {
    let configJson: String
    let coreName: String
    let ipv6Enabled: Bool
    let memoryLimitMb: Int
}

class XCoreVpnPlugin: Plugin {

    @objc public func startVpn(_ invoke: Invoke) throws {
        let args = try invoke.parseArgs(StartVpnArgs.self)
        guard let sharedDir = FileManager.default.containerURL(
            forSecurityApplicationGroupIdentifier: appGroupIdentifier
        ) else {
            invoke.reject("无法访问 App Groups 共享目录 (\(appGroupIdentifier))")
            return
        }

        let configURL = sharedDir.appendingPathComponent("singbox_config.json")
        try args.configJson.write(to: configURL, atomically: true, encoding: .utf8)

        loadOrCreateManager { result in
            switch result {
            case .failure(let error):
                invoke.reject("加载 VPN 配置失败: \(error.localizedDescription)")
            case .success(let manager):
                do {
                    let options: [String: NSObject] = [
                        "ipv6Enabled": NSNumber(value: args.ipv6Enabled),
                        "memoryLimitMb": NSNumber(value: min(args.memoryLimitMb, 36))
                    ]
                    try (manager.connection as? NETunnelProviderSession)?.startTunnel(options: options)
                    invoke.resolve([
                        "connected": true,
                        "coreName": "libbox",
                        "networkType": "wifi"
                    ])
                } catch {
                    invoke.reject("启动 iOS PacketTunnel 失败: \(error.localizedDescription)")
                }
            }
        }
    }

    @objc public func stopVpn(_ invoke: Invoke) throws {
        NETunnelProviderManager.loadAllFromPreferences { managers, error in
            if let error = error {
                invoke.reject("读取 VPN 配置失败: \(error.localizedDescription)")
                return
            }
            managers?.first?.connection.stopVPNTunnel()
            invoke.resolve([
                "connected": false,
                "coreName": "libbox",
                "networkType": "wifi"
            ])
        }
    }

    @objc public func getStatus(_ invoke: Invoke) throws {
        NETunnelProviderManager.loadAllFromPreferences { managers, _ in
            let status = managers?.first?.connection.status
            let connected = (status == .connected || status == .connecting || status == .reasserting)
            invoke.resolve([
                "connected": connected,
                "coreName": "libbox",
                "networkType": "wifi"
            ])
        }
    }

    private func loadOrCreateManager(
        completion: @escaping (Result<NETunnelProviderManager, Error>) -> Void
    ) {
        NETunnelProviderManager.loadAllFromPreferences { managers, error in
            if let error = error {
                completion(.failure(error))
                return
            }
            let manager = managers?.first ?? NETunnelProviderManager()
            let proto = NETunnelProviderProtocol()
            proto.providerBundleIdentifier = tunnelBundleIdentifier
            proto.serverAddress = "XCore"
            manager.protocolConfiguration = proto
            manager.localizedDescription = "XCore"
            manager.isEnabled = true

            manager.saveToPreferences { saveError in
                if let saveError = saveError {
                    completion(.failure(saveError))
                    return
                }
                manager.loadFromPreferences { reloadError in
                    if let reloadError = reloadError {
                        completion(.failure(reloadError))
                    } else {
                        completion(.success(manager))
                    }
                }
            }
        }
    }
}

@_cdecl("init_plugin_xcore_vpn")
func initPlugin() -> Plugin {
    return XCoreVpnPlugin()
}
