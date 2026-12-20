import Foundation
import Libbox
import Network
import NetworkExtension

private let appGroupIdentifier = "group.com.xcore.client"

/// iOS NEPacketTunnelProvider integrating Libbox.xcframework (sing-box >= 1.12).
/// Enforces Go runtime memory ceiling strictly below the iOS 50 MB NetworkExtension redline
/// via GOMEMLIMIT=32MiB + LibboxSetMemoryLimit(true), and monitors Wi-Fi <-> 4G/5G transitions
/// via NWPathMonitor to flush routes and DNS cache immediately.
class PacketTunnelProvider: NEPacketTunnelProvider {

    private var boxService: LibboxBoxService?
    private var pathMonitor: NWPathMonitor?
    private let monitorQueue = DispatchQueue(label: "com.xcore.vpn.pathmonitor")
    private var lastInterfaceType: NWInterface.InterfaceType?

    override func startTunnel(
        options: [String: NSObject]?,
        completionHandler: @escaping (Error?) -> Void
    ) {
        // Hard memory cap well below iOS 50 MB NetworkExtension Jetsam limit.
        let limitMb = (options?["memoryLimitMb"] as? NSNumber)?.intValue ?? 32
        let safeLimit = max(16, min(limitMb, 36))
        setenv("GOMEMLIMIT", "\(safeLimit)MiB", 1)
        setenv("GOGC", "20", 1)
        LibboxSetMemoryLimit(true)

        guard let sharedDir = FileManager.default.containerURL(
            forSecurityApplicationGroupIdentifier: appGroupIdentifier
        ) else {
            completionHandler(NSError(domain: "XCore", code: 1, userInfo: [
                NSLocalizedDescriptionKey: "App Groups container unavailable"
            ]))
            return
        }

        let configURL = sharedDir.appendingPathComponent("singbox_config.json")
        guard let configJson = try? String(contentsOf: configURL, encoding: .utf8) else {
            completionHandler(NSError(domain: "XCore", code: 2, userInfo: [
                NSLocalizedDescriptionKey: "Missing sing-box config in App Groups"
            ]))
            return
        }

        let ipv6Enabled = (options?["ipv6Enabled"] as? NSNumber)?.boolValue ?? true
        let settings = buildTunnelNetworkSettings(ipv6Enabled: ipv6Enabled)

        setTunnelNetworkSettings(settings) { [weak self] error in
            guard let self = self else { return }
            if let error = error {
                completionHandler(error)
                return
            }

            let setupOpts = LibboxSetupOptions()
            setupOpts.basePath = sharedDir.path
            setupOpts.workingPath = sharedDir.path
            setupOpts.tempPath = sharedDir.appendingPathComponent("tmp").path
            var setupErr: NSError?
            LibboxSetup(setupOpts, &setupErr)
            if let setupErr = setupErr {
                completionHandler(setupErr)
                return
            }

            var serviceErr: NSError?
            let platform = ApplePlatformBridge(provider: self)
            guard let service = LibboxNewService(configJson, platform, &serviceErr) else {
                completionHandler(serviceErr)
                return
            }

            do {
                try service.start()
                self.boxService = service
                self.startNetworkPathMonitor()
                completionHandler(nil)
            } catch {
                completionHandler(error)
            }
        }
    }

    override func stopTunnel(
        with reason: NEProviderStopReason,
        completionHandler: @escaping () -> Void
    ) {
        pathMonitor?.cancel()
        pathMonitor = nil
        try? boxService?.close()
        boxService = nil
        completionHandler()
    }

    private func buildTunnelNetworkSettings(ipv6Enabled: Bool) -> NEPacketTunnelNetworkSettings {
        let settings = NEPacketTunnelNetworkSettings(tunnelRemoteAddress: "172.19.0.2")
        settings.mtu = 1400

        let ipv4 = NEIPv4Settings(addresses: ["172.19.0.1"], subnetMasks: ["255.255.255.252"])
        ipv4.includedRoutes = [NEIPv4Route.default()]
        settings.ipv4Settings = ipv4

        if ipv6Enabled {
            let ipv6 = NEIPv6Settings(addresses: ["fdfe:dcba:9876::1"], networkPrefixLengths: [126])
            ipv6.includedRoutes = [NEIPv6Route.default()]
            settings.ipv6Settings = ipv6
        }

        let dns = NEDNSSettings(servers: ["172.19.0.2"])
        dns.matchDomains = [""]
        settings.dnsSettings = dns
        return settings
    }

    private func startNetworkPathMonitor() {
        let monitor = NWPathMonitor()
        monitor.pathUpdateHandler = { [weak self] path in
            guard let self = self else { return }
            let nextType: NWInterface.InterfaceType?
            if path.usesInterfaceType(.wifi) {
                nextType = .wifi
            } else if path.usesInterfaceType(.cellular) {
                nextType = .cellular
            } else if path.usesInterfaceType(.wiredEthernet) {
                nextType = .wiredEthernet
            } else {
                nextType = nil
            }

            if self.lastInterfaceType != nil && self.lastInterfaceType != nextType {
                try? self.boxService?.resetNetwork()
            }
            self.lastInterfaceType = nextType
        }
        monitor.start(queue: monitorQueue)
        pathMonitor = monitor
    }
}

final class ApplePlatformBridge: NSObject, LibboxPlatformInterfaceProtocol {
    private weak var provider: PacketTunnelProvider?

    init(provider: PacketTunnelProvider) {
        self.provider = provider
    }

    func openTun(_ options: LibboxTunOptionsProtocol?, ret0_: UnsafeMutablePointer<Int32>?) throws {
        guard let provider = provider else { return }
        if let fd = provider.packetFlow.value(forKeyPath: "socket.fileDescriptor") as? Int32 {
            ret0_?.pointee = fd
        }
    }

    func underNetworkExtension() -> Bool { true }
    func includeAllNetworks() -> Bool { false }
    func usePlatformAutoDetectInterfaceControl() -> Bool { false }
    func autoDetectInterfaceControl(_ fd: Int32) throws {}
    func clearDNSCache() {}
    func startDefaultInterfaceMonitor(_ listener: LibboxInterfaceUpdateListenerProtocol?) throws {}
    func closeDefaultInterfaceMonitor(_ listener: LibboxInterfaceUpdateListenerProtocol?) throws {}
    func getInterfaces() throws -> LibboxNetworkInterfaceIteratorProtocol {
        throw NSError(domain: "XCore", code: 3)
    }
    func readWIFIState() -> LibboxWIFIState? { nil }
    func localDNSTransport() -> LibboxLocalDNSTransportProtocol? { nil }
    func systemCertificates() -> LibboxStringIteratorProtocol? { nil }
    func send(_ notification: LibboxNotification?) throws {}
    func useProcFS() -> Bool { false }
    func findConnectionOwner(
        _ ipProtocol: Int32,
        sourceAddress: String?,
        sourcePort: Int32,
        destinationAddress: String?,
        destinationPort: Int32,
        ret0_: UnsafeMutablePointer<Int32>?
    ) throws {
        ret0_?.pointee = -1
    }
    func packageName(byUid uid: Int32) throws -> String { "" }
    func uid(byPackageName packageName: String?) throws -> Int32 { -1 }
}
