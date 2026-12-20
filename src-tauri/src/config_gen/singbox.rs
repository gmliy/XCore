use crate::error::{AppError, AppResult};
use crate::models::{AppSettings, ProxyMode, ProxyNode};
use serde_json::{json, Map, Value};
use std::net::IpAddr;
use std::path::Path;
use url::Url;

fn parse_doh_parts(doh_url: &str, fallback_host: &str) -> (String, u16, String) {
    if let Ok(u) = Url::parse(doh_url) {
        let host = u.host_str().unwrap_or(fallback_host).to_string();
        let port = u.port().unwrap_or(443);
        let path = if u.path().is_empty() || u.path() == "/" {
            "/dns-query".to_string()
        } else {
            u.path().to_string()
        };
        (host, port, path)
    } else {
        (fallback_host.to_string(), 443, "/dns-query".to_string())
    }
}

fn is_ip_literal(host: &str) -> bool {
    let stripped = host.trim_start_matches('[').trim_end_matches(']');
    stripped.parse::<IpAddr>().is_ok()
}

/// Strictly conforms to sing-box >= 1.12 schema:
/// - New DNS server objects (`type: "https"`, `type: "udp"`, `type: "fakeip"`, `type: "local"`).
/// - Automatically attaches `domain_resolver: "dns_bootstrap"` when a DoH server uses a domain name.
/// - Route actions (`action: "sniff"`, `action: "hijack-dns"`, `action: "route"`).
/// - Binary rule_set (.srs) instead of removed legacy `geosite`/`geoip` fields.
/// - `route.default_domain_resolver` instead of deprecated outbound DNS rule.
/// - TUN `address` array instead of deprecated `inet4_address`/`inet6_address`.
/// - All local listeners strictly bound to `127.0.0.1`.
pub fn build_singbox_config(
    node: &ProxyNode,
    settings: &AppSettings,
    ruleset_dir: &Path,
    clash_api_port: u16,
    clash_api_secret: &str,
    is_mobile: bool,
) -> AppResult<String> {
    let proxy_outbound = build_proxy_outbound(node)?;
    let (cn_host, cn_port, cn_path) = parse_doh_parts(&settings.cn_dns, "223.5.5.5");
    let (remote_host, remote_port, remote_path) =
        parse_doh_parts(&settings.remote_dns, "1.1.1.1");

    let mut dns_remote = Map::new();
    dns_remote.insert("type".into(), json!("https"));
    dns_remote.insert("tag".into(), json!("dns_remote"));
    dns_remote.insert("server".into(), json!(remote_host));
    dns_remote.insert("server_port".into(), json!(remote_port));
    dns_remote.insert("path".into(), json!(remote_path));
    dns_remote.insert("detour".into(), json!("proxy"));
    if !is_ip_literal(&remote_host) {
        dns_remote.insert("domain_resolver".into(), json!("dns_bootstrap"));
    }

    let mut dns_cn = Map::new();
    dns_cn.insert("type".into(), json!("https"));
    dns_cn.insert("tag".into(), json!("dns_cn"));
    dns_cn.insert("server".into(), json!(cn_host));
    dns_cn.insert("server_port".into(), json!(cn_port));
    dns_cn.insert("path".into(), json!(cn_path));
    if !is_ip_literal(&cn_host) {
        dns_cn.insert("domain_resolver".into(), json!("dns_bootstrap"));
    }

    let mut dns_servers = vec![
        Value::Object(dns_remote),
        Value::Object(dns_cn),
        json!({
            "type": "udp",
            "tag": "dns_bootstrap",
            "server": "223.5.5.5",
            "server_port": 53
        }),
        json!({
            "type": "local",
            "tag": "dns_local"
        }),
    ];

    let use_fakeip = settings.fakeip_enabled && settings.proxy_mode != ProxyMode::Direct;
    if use_fakeip {
        let mut fakeip = Map::new();
        fakeip.insert("type".into(), json!("fakeip"));
        fakeip.insert("tag".into(), json!("dns_fakeip"));
        fakeip.insert("inet4_range".into(), json!("198.18.0.0/15"));
        if settings.ipv6_enabled {
            fakeip.insert("inet6_range".into(), json!("fc00::/18"));
        }
        dns_servers.push(Value::Object(fakeip));
    }

    let mut dns_rules = Vec::new();
    if settings.proxy_mode == ProxyMode::Rule {
        dns_rules.push(json!({
            "rule_set": "geosite-cn",
            "action": "route",
            "server": "dns_cn"
        }));
    }

    if use_fakeip {
        dns_rules.push(json!({
            "query_type": if settings.ipv6_enabled {
                json!(["A", "AAAA"])
            } else {
                json!(["A"])
            },
            "action": "route",
            "server": "dns_fakeip"
        }));
    }

    let dns_final = match settings.proxy_mode {
        ProxyMode::Direct => "dns_cn",
        ProxyMode::Rule | ProxyMode::Global => "dns_remote",
    };

    let mut inbounds = vec![json!({
        "type": "mixed",
        "tag": "mixed-in",
        "listen": "127.0.0.1",
        "listen_port": settings.mixed_port
    })];

    if settings.tun_enabled || is_mobile {
        let addresses = if settings.ipv6_enabled {
            json!(["172.19.0.1/30", "fdfe:dcba:9876::1/126"])
        } else {
            json!(["172.19.0.1/30"])
        };
        inbounds.push(json!({
            "type": "tun",
            "tag": "tun-in",
            "address": addresses,
            "mtu": 1400,
            "auto_route": true,
            "strict_route": true,
            "stack": if is_mobile { "gvisor" } else { "mixed" }
        }));
    }

    let geosite_cn_path = ruleset_dir.join("geosite-cn.srs");
    let geoip_cn_path = ruleset_dir.join("geoip-cn.srs");

    let rule_set = vec![
        if geosite_cn_path.exists() {
            json!({
                "type": "local",
                "tag": "geosite-cn",
                "format": "binary",
                "path": geosite_cn_path.to_string_lossy()
            })
        } else {
            json!({
                "type": "remote",
                "tag": "geosite-cn",
                "format": "binary",
                "url": "https://raw.githubusercontent.com/SagerNet/sing-geosite/rule-set/geosite-cn.srs",
                "download_detour": "direct"
            })
        },
        if geoip_cn_path.exists() {
            json!({
                "type": "local",
                "tag": "geoip-cn",
                "format": "binary",
                "path": geoip_cn_path.to_string_lossy()
            })
        } else {
            json!({
                "type": "remote",
                "tag": "geoip-cn",
                "format": "binary",
                "url": "https://raw.githubusercontent.com/SagerNet/sing-geoip/rule-set/geoip-cn.srs",
                "download_detour": "direct"
            })
        },
    ];

    let mut route_rules = vec![
        json!({ "action": "sniff" }),
        json!({ "protocol": "dns", "action": "hijack-dns" }),
        json!({ "ip_is_private": true, "action": "route", "outbound": "direct" }),
    ];

    // User-defined rules take precedence over the built-in geo routing:
    // sing-box >= 1.12 route rules use `domain_suffix` / `ip_cidr` matchers
    // with an explicit `action: "route"` + `outbound` pair.
    let (direct_domains, direct_cidrs) =
        crate::config_gen::split_rule_entries(&settings.direct_rules);
    if !direct_domains.is_empty() || !direct_cidrs.is_empty() {
        let mut rule = Map::new();
        if !direct_domains.is_empty() {
            rule.insert("domain_suffix".into(), json!(direct_domains));
        }
        if !direct_cidrs.is_empty() {
            rule.insert("ip_cidr".into(), json!(direct_cidrs));
        }
        rule.insert("action".into(), json!("route"));
        rule.insert("outbound".into(), json!("direct"));
        route_rules.push(Value::Object(rule));
    }
    let (proxy_domains, proxy_cidrs) =
        crate::config_gen::split_rule_entries(&settings.proxy_rules);
    if !proxy_domains.is_empty() || !proxy_cidrs.is_empty() {
        let mut rule = Map::new();
        if !proxy_domains.is_empty() {
            rule.insert("domain_suffix".into(), json!(proxy_domains));
        }
        if !proxy_cidrs.is_empty() {
            rule.insert("ip_cidr".into(), json!(proxy_cidrs));
        }
        rule.insert("action".into(), json!("route"));
        rule.insert("outbound".into(), json!("proxy"));
        route_rules.push(Value::Object(rule));
    }

    if settings.proxy_mode == ProxyMode::Rule {
        route_rules.push(json!({
            "rule_set": ["geosite-cn", "geoip-cn"],
            "action": "route",
            "outbound": "direct"
        }));
    }

    let final_outbound = match settings.proxy_mode {
        ProxyMode::Direct => "direct",
        ProxyMode::Rule | ProxyMode::Global => "proxy",
    };

    let mut experimental = Map::new();
    experimental.insert(
        "cache_file".into(),
        json!({
            "enabled": true,
            "store_fakeip": use_fakeip
        }),
    );
    if !is_mobile {
        experimental.insert(
            "clash_api".into(),
            json!({
                "external_controller": format!("127.0.0.1:{}", clash_api_port),
                "secret": clash_api_secret
            }),
        );
    }

    let config = json!({
        "log": {
            "level": "warn",
            "timestamp": true
        },
        "dns": {
            "servers": dns_servers,
            "rules": dns_rules,
            "final": dns_final,
            "strategy": if settings.ipv6_enabled { "prefer_ipv4" } else { "ipv4_only" },
            "independent_cache": true
        },
        "inbounds": inbounds,
        "outbounds": [
            proxy_outbound,
            {
                "type": "direct",
                "tag": "direct"
            }
        ],
        "route": {
            "rules": route_rules,
            "rule_set": rule_set,
            "final": final_outbound,
            "auto_detect_interface": !is_mobile,
            "default_domain_resolver": "dns_bootstrap"
        },
        "experimental": Value::Object(experimental)
    });

    Ok(serde_json::to_string_pretty(&config)?)
}

fn build_tls_object(node: &ProxyNode) -> Option<Value> {
    let tls_mode = node.tls.as_deref()?;
    let mut tls = Map::new();
    tls.insert("enabled".into(), json!(true));
    tls.insert(
        "server_name".into(),
        json!(node.sni.clone().unwrap_or_else(|| node.server.clone())),
    );
    if node.allow_insecure {
        tls.insert("insecure".into(), json!(true));
    }
    if !node.alpn.is_empty() {
        tls.insert("alpn".into(), json!(node.alpn));
    }
    if let Some(fp) = &node.fingerprint {
        if !fp.is_empty() {
            tls.insert(
                "utls".into(),
                json!({
                    "enabled": true,
                    "fingerprint": fp
                }),
            );
        }
    }
    if tls_mode == "reality" {
        if let Some(r) = &node.reality {
            tls.insert(
                "reality".into(),
                json!({
                    "enabled": true,
                    "public_key": r.public_key,
                    "short_id": r.short_id
                }),
            );
            if !tls.contains_key("utls") {
                tls.insert(
                    "utls".into(),
                    json!({
                        "enabled": true,
                        "fingerprint": "chrome"
                    }),
                );
            }
        }
    }
    Some(Value::Object(tls))
}

fn build_transport_object(node: &ProxyNode) -> Option<Value> {
    let t = node.transport.as_deref()?;
    match t {
        "ws" => {
            let mut obj = Map::new();
            obj.insert("type".into(), json!("ws"));
            if let Some(p) = &node.transport_path {
                obj.insert("path".into(), json!(p));
            }
            if let Some(h) = &node.transport_host {
                obj.insert("headers".into(), json!({ "Host": h }));
            }
            Some(Value::Object(obj))
        }
        "grpc" => Some(json!({
            "type": "grpc",
            "service_name": node.service_name.clone().unwrap_or_default()
        })),
        "httpupgrade" => {
            let mut obj = Map::new();
            obj.insert("type".into(), json!("httpupgrade"));
            if let Some(p) = &node.transport_path {
                obj.insert("path".into(), json!(p));
            }
            if let Some(h) = &node.transport_host {
                obj.insert("host".into(), json!(h));
            }
            Some(Value::Object(obj))
        }
        _ => None,
    }
}

fn build_proxy_outbound(node: &ProxyNode) -> AppResult<Value> {
    let mut ob = Map::new();
    ob.insert("tag".into(), json!("proxy"));
    ob.insert("server".into(), json!(node.server));
    ob.insert("server_port".into(), json!(node.port));

    match node.protocol.as_str() {
        "vless" => {
            ob.insert("type".into(), json!("vless"));
            ob.insert(
                "uuid".into(),
                json!(node.uuid.clone().ok_or_else(|| AppError::InvalidConfig("VLESS 缺少 UUID".into()))?),
            );
            if let Some(flow) = &node.flow {
                ob.insert("flow".into(), json!(flow));
            }
            if let Some(tls) = build_tls_object(node) {
                ob.insert("tls".into(), tls);
            }
            if let Some(tr) = build_transport_object(node) {
                ob.insert("transport".into(), tr);
            }
        }
        "hysteria2" => {
            ob.insert("type".into(), json!("hysteria2"));
            ob.insert(
                "password".into(),
                json!(node.password.clone().ok_or_else(|| AppError::InvalidConfig("Hysteria2 缺少密码".into()))?),
            );
            if let Some(obfs_type) = &node.obfs {
                ob.insert(
                    "obfs".into(),
                    json!({
                        "type": obfs_type,
                        "password": node.obfs_password.clone().unwrap_or_default()
                    }),
                );
            }
            if let Some(tls) = build_tls_object(node) {
                ob.insert("tls".into(), tls);
            }
        }
        "anytls" => {
            ob.insert("type".into(), json!("anytls"));
            ob.insert(
                "password".into(),
                json!(node.password.clone().ok_or_else(|| AppError::InvalidConfig("AnyTLS 缺少密码".into()))?),
            );
            ob.insert("idle_session_check_interval".into(), json!("30s"));
            ob.insert("idle_session_timeout".into(), json!("30s"));
            ob.insert("min_idle_session".into(), json!(0));
            if let Some(tls) = build_tls_object(node) {
                ob.insert("tls".into(), tls);
            }
        }
        "tuic" => {
            ob.insert("type".into(), json!("tuic"));
            ob.insert(
                "uuid".into(),
                json!(node.uuid.clone().ok_or_else(|| AppError::InvalidConfig("TUIC 缺少 UUID".into()))?),
            );
            ob.insert("password".into(), json!(node.password.clone().unwrap_or_default()));
            ob.insert(
                "congestion_control".into(),
                json!(node.congestion_control.clone().unwrap_or_else(|| "bbr".into())),
            );
            if let Some(tls) = build_tls_object(node) {
                ob.insert("tls".into(), tls);
            }
        }
        "trojan" => {
            ob.insert("type".into(), json!("trojan"));
            ob.insert(
                "password".into(),
                json!(node.password.clone().ok_or_else(|| AppError::InvalidConfig("Trojan 缺少密码".into()))?),
            );
            if let Some(tls) = build_tls_object(node) {
                ob.insert("tls".into(), tls);
            }
            if let Some(tr) = build_transport_object(node) {
                ob.insert("transport".into(), tr);
            }
        }
        "shadowsocks" => {
            ob.insert("type".into(), json!("shadowsocks"));
            ob.insert(
                "method".into(),
                json!(node.cipher.clone().unwrap_or_else(|| "2022-blake3-aes-128-gcm".into())),
            );
            ob.insert(
                "password".into(),
                json!(node.password.clone().ok_or_else(|| AppError::InvalidConfig("Shadowsocks 缺少密码".into()))?),
            );
        }
        "vmess" => {
            ob.insert("type".into(), json!("vmess"));
            ob.insert(
                "uuid".into(),
                json!(node.uuid.clone().ok_or_else(|| AppError::InvalidConfig("VMess 缺少 UUID".into()))?),
            );
            ob.insert("security".into(), json!(node.cipher.clone().unwrap_or_else(|| "auto".into())));
            if let Some(tls) = build_tls_object(node) {
                ob.insert("tls".into(), tls);
            }
            if let Some(tr) = build_transport_object(node) {
                ob.insert("transport".into(), tr);
            }
        }
        other => {
            return Err(AppError::InvalidConfig(format!(
                "sing-box 不支持协议 {}",
                other
            )));
        }
    }

    Ok(Value::Object(ob))
}
