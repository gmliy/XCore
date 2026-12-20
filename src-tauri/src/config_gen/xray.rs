use crate::error::{AppError, AppResult};
use crate::models::{AppSettings, ProxyMode, ProxyNode};
use serde_json::{json, Map, Value};

/// Strictly conforms to Xray-core JSON specification:
/// - Specialized for VLESS + XHTTP (SplitHTTP) + REALITY and mKCP anti-censorship transports.
/// - Clears `flow` automatically on non-raw transports (XTLS Vision only applies to raw TCP).
/// - Local SOCKS5 and HTTP inbounds strictly bound to `127.0.0.1`.
/// - Split DoH DNS + FakeDNS + geosite:cn / geoip:cn / geoip:private routing.
pub fn build_xray_config(node: &ProxyNode, settings: &AppSettings) -> AppResult<String> {
    let socks_port = settings.mixed_port;
    let http_port = settings.mixed_port.saturating_add(1);

    let outbound = build_xray_outbound(node)?;

    let mut rules = vec![json!({
        "type": "field",
        "ip": ["geoip:private"],
        "outboundTag": "direct"
    })];

    // User-defined rules take precedence over the built-in geo routing and
    // the per-mode catch-all rules. Xray domain matchers use the `domain:`
    // prefix (matches the domain and all its subdomains); the `ip` field
    // accepts CIDR notation directly.
    let (direct_domains, direct_cidrs) =
        crate::config_gen::split_rule_entries(&settings.direct_rules);
    let (proxy_domains, proxy_cidrs) =
        crate::config_gen::split_rule_entries(&settings.proxy_rules);
    if !direct_domains.is_empty() {
        rules.push(json!({
            "type": "field",
            "domain": direct_domains
                .iter()
                .map(|d| format!("domain:{}", d))
                .collect::<Vec<_>>(),
            "outboundTag": "direct"
        }));
    }
    if !direct_cidrs.is_empty() {
        rules.push(json!({
            "type": "field",
            "ip": direct_cidrs,
            "outboundTag": "direct"
        }));
    }
    if !proxy_domains.is_empty() {
        rules.push(json!({
            "type": "field",
            "domain": proxy_domains
                .iter()
                .map(|d| format!("domain:{}", d))
                .collect::<Vec<_>>(),
            "outboundTag": "proxy"
        }));
    }
    if !proxy_cidrs.is_empty() {
        rules.push(json!({
            "type": "field",
            "ip": proxy_cidrs,
            "outboundTag": "proxy"
        }));
    }

    match settings.proxy_mode {
        ProxyMode::Rule => {
            rules.push(json!({
                "type": "field",
                "domain": ["geosite:cn"],
                "outboundTag": "direct"
            }));
            rules.push(json!({
                "type": "field",
                "ip": ["geoip:cn"],
                "outboundTag": "direct"
            }));
            rules.push(json!({
                "type": "field",
                "network": "tcp,udp",
                "outboundTag": "proxy"
            }));
        }
        ProxyMode::Global => {
            rules.push(json!({
                "type": "field",
                "network": "tcp,udp",
                "outboundTag": "proxy"
            }));
        }
        ProxyMode::Direct => {
            rules.push(json!({
                "type": "field",
                "network": "tcp,udp",
                "outboundTag": "direct"
            }));
        }
    }

    let use_fakedns = settings.fakeip_enabled && settings.proxy_mode != ProxyMode::Direct;
    let mut dns_servers = vec![
        json!({
            "address": settings.cn_dns,
            "domains": ["geosite:cn", "geosite:private"],
            "expectIPs": ["geoip:cn"]
        }),
        json!(if settings.proxy_mode == ProxyMode::Direct {
            settings.cn_dns.as_str()
        } else {
            settings.remote_dns.as_str()
        }),
    ];
    if use_fakedns {
        dns_servers.insert(0, json!("fakedns"));
    }

    let mut root = json!({
        "log": {
            "loglevel": "warning"
        },
        "dns": {
            "servers": dns_servers,
            "queryStrategy": if settings.ipv6_enabled { "UseIP" } else { "UseIPv4" }
        },
        "inbounds": [
            {
                "tag": "socks-in",
                "listen": "127.0.0.1",
                "port": socks_port,
                "protocol": "socks",
                "settings": { "udp": true },
                "sniffing": {
                    "enabled": true,
                    "destOverride": ["http", "tls", "quic", "fakedns"]
                }
            },
            {
                "tag": "http-in",
                "listen": "127.0.0.1",
                "port": http_port,
                "protocol": "http",
                "sniffing": {
                    "enabled": true,
                    "destOverride": ["http", "tls", "quic", "fakedns"]
                }
            }
        ],
        "outbounds": [
            outbound,
            {
                "tag": "direct",
                "protocol": "freedom",
                "settings": {
                    "domainStrategy": if settings.ipv6_enabled { "UseIP" } else { "UseIPv4" }
                }
            }
        ],
        "routing": {
            "domainStrategy": "IPIfNonMatch",
            "rules": rules
        }
    });

    if use_fakedns {
        let mut pools = vec![json!({
            "ipPool": "198.18.0.0/15",
            "poolSize": 65535
        })];
        if settings.ipv6_enabled {
            pools.push(json!({
                "ipPool": "fc00::/18",
                "poolSize": 65535
            }));
        }
        root["fakedns"] = Value::Array(pools);
    }

    Ok(serde_json::to_string_pretty(&root)?)
}

fn build_xray_outbound(node: &ProxyNode) -> AppResult<Value> {
    let network = match node.transport.as_deref() {
        Some("xhttp") | Some("splithttp") => "xhttp",
        Some("kcp") | Some("mkcp") => "kcp",
        Some("ws") => "ws",
        Some("grpc") => "grpc",
        Some("httpupgrade") => "httpupgrade",
        _ => "raw",
    };

    let security = match node.tls.as_deref() {
        Some("reality") => "reality",
        Some("tls") => "tls",
        _ => "none",
    };

    let mut stream = Map::new();
    stream.insert("network".into(), json!(network));
    stream.insert("security".into(), json!(security));

    if security == "reality" {
        let r = node
            .reality
            .as_ref()
            .ok_or_else(|| AppError::InvalidConfig("Xray REALITY 缺少参数".into()))?;
        stream.insert(
            "realitySettings".into(),
            json!({
                "serverName": node.sni.clone().unwrap_or_else(|| node.server.clone()),
                "fingerprint": node.fingerprint.clone().unwrap_or_else(|| "chrome".into()),
                "publicKey": r.public_key,
                "shortId": r.short_id,
                "spiderX": r.spider_x.clone().unwrap_or_else(|| "/".into())
            }),
        );
    } else if security == "tls" {
        stream.insert(
            "tlsSettings".into(),
            json!({
                "serverName": node.sni.clone().unwrap_or_else(|| node.server.clone()),
                "fingerprint": node.fingerprint.clone().unwrap_or_else(|| "chrome".into()),
                "allowInsecure": node.allow_insecure,
                "alpn": if node.alpn.is_empty() { json!(["h2", "http/1.1"]) } else { json!(node.alpn) }
            }),
        );
    }

    match network {
        "xhttp" => {
            stream.insert(
                "xhttpSettings".into(),
                json!({
                    "path": node.transport_path.clone().unwrap_or_else(|| "/".into()),
                    "host": node.transport_host.clone().unwrap_or_default(),
                    "mode": node.transport_mode.clone().unwrap_or_else(|| "auto".into())
                }),
            );
        }
        "ws" => {
            let mut ws = Map::new();
            ws.insert(
                "path".into(),
                json!(node.transport_path.clone().unwrap_or_else(|| "/".into())),
            );
            if let Some(h) = &node.transport_host {
                if !h.is_empty() {
                    ws.insert("host".into(), json!(h));
                    ws.insert("headers".into(), json!({ "Host": h }));
                }
            }
            stream.insert("wsSettings".into(), Value::Object(ws));
        }
        "grpc" => {
            stream.insert(
                "grpcSettings".into(),
                json!({
                    "serviceName": node.service_name.clone().unwrap_or_default(),
                    "multiMode": true
                }),
            );
        }
        "kcp" => {
            stream.insert(
                "kcpSettings".into(),
                json!({
                    "mtu": 1350,
                    "tti": 20,
                    "uplinkCapacity": 12,
                    "downlinkCapacity": 100,
                    "congestion": true
                }),
            );
        }
        _ => {}
    }

    // Xray-core XTLS Vision flow is only valid on raw/TCP transport.
    let safe_flow = if network == "raw" {
        node.flow.clone().unwrap_or_default()
    } else {
        String::new()
    };

    let settings = match node.protocol.as_str() {
        "vless" => json!({
            "vnext": [{
                "address": node.server,
                "port": node.port,
                "users": [{
                    "id": node.uuid.clone().ok_or_else(|| AppError::InvalidConfig("VLESS 缺少 UUID".into()))?,
                    "encryption": "none",
                    "flow": safe_flow
                }]
            }]
        }),
        "vmess" => json!({
            "vnext": [{
                "address": node.server,
                "port": node.port,
                "users": [{
                    "id": node.uuid.clone().ok_or_else(|| AppError::InvalidConfig("VMess 缺少 UUID".into()))?,
                    "security": node.cipher.clone().unwrap_or_else(|| "auto".into())
                }]
            }]
        }),
        "trojan" => json!({
            "servers": [{
                "address": node.server,
                "port": node.port,
                "password": node.password.clone().ok_or_else(|| AppError::InvalidConfig("Trojan 缺少密码".into()))?
            }]
        }),
        "shadowsocks" => json!({
            "servers": [{
                "address": node.server,
                "port": node.port,
                "method": node.cipher.clone().unwrap_or_else(|| "2022-blake3-aes-128-gcm".into()),
                "password": node.password.clone().unwrap_or_default()
            }]
        }),
        other => {
            return Err(AppError::InvalidConfig(format!(
                "Xray-core 不支持协议 {}",
                other
            )));
        }
    };

    Ok(json!({
        "tag": "proxy",
        "protocol": node.protocol,
        "settings": settings,
        "streamSettings": Value::Object(stream)
    }))
}
