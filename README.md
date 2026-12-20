# XCore

四端（macOS / Windows / Android / iOS）轻量代理客户端，基于 Tauri v2（Rust + React + TypeScript + Tailwind CSS）。

## 核心特性

- **桌面端三核自动调度（macOS / Windows）**：内置 `sing-box`（>= 1.12，默认主力）、`Mihomo`（Clash 策略组 / Snell / ShadowQUIC）、`Xray-core`（VLESS+XHTTP+REALITY / mKCP），按节点协议自动选核或手动切换。切换时自动停旧进程、执行配置校验（`sing-box check` / `mihomo -t` / `xray run -test`）后再启动。
- **按需下载与 SHA256 校验**：内核二进制与二进制规则集（`geosite-cn.srs` / `geoip-cn.srs`）按需下载并校验 SHA256。
- **系统代理与 TUN 提权**：通过 `sysproxy` 管理 127.0.0.1 系统代理（退出/关闭窗口自动恢复并回收子进程）；提供 macOS LaunchDaemon 与 Windows Service TUN 提权方案与原生系统托盘。
- **移动端原生 VPN 扩展（Android / iOS）**：通过 `tauri-plugin-xcore-vpn` 桥接 Android `VpnService`（Kotlin + `libbox.aar`）与 iOS `NEPacketTunnelProvider`（Swift + `Libbox.xcframework` + `GOMEMLIMIT=32MiB` 严控 50MB 内存红线），内置 Wi-Fi 与 4G/5G 网络切换路由与 DNS 缓存重置。
- **订阅解析与防泄漏分流**：支持 sing-box JSON、Clash/Mihomo YAML、Base64 通用 URI（VLESS+REALITY/XHTTP、Hysteria2、AnyTLS、TUIC、Trojan、SS2022、VMess、Snell），严格绑定 `127.0.0.1`，每次启动随机生成 Clash API Bearer Secret，日志自动脱敏。

## 本地开发

```bash
npm install
npm run tauri dev
```

## GitHub Actions 四端云端打包

推送 `v*` 标签（如 `git tag v1.0.0 && git push origin v1.0.0`）或在 Actions 页面手动触发 `XCore Release Build`。
iOS 签名证书（`IOS_CERTIFICATE_BASE64`、`IOS_CERTIFICATE_PASSWORD`、`IOS_PROVISION_PROFILE_BASE64`、`IOS_EXTENSION_PROVISION_PROFILE_BASE64`、`APPLE_DEVELOPMENT_TEAM`）配置于仓库 Secrets 时自动输出签名 `.ipa`，未配置时自动输出未签名 `.ipa` 供自签（AltStore / SideStore / TrollStore）。
