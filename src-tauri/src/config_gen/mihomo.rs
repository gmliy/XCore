use crate::error::{AppError, AppResult};
use crate::models::{AppSettings, ProxyMode, ProxyNode};
use serde_yaml::{Mapping, Value};

fn kv(k: &str, v: Value) -> (Value, Value) {
    (Value::String(k.to_string()), v)
}

/// Strictly conforms to Mihomo (Clash Meta) YAML specification:
/// - `bind-address: 127.0.0.1` and `external-controller: 127.0.0.1:<port>` with random `secret`.
/// - Supports Snell (v4 UDP / v1-v3 TCP), ShadowQUIC, AnyTLS, Hysteria2, TUIC, VLESS+REALITY, Trojan, SS2022, VMess.
/// - Dual-stack IPv4/IPv6 + FakeIP + domestic/foreign DoH split DNS.
pub fn build_mihomo_config(
    node: &ProxyNode,
    settings: &AppSettings,
    clash_api_port: u16,
    clash_api_secret: &str,
) -> AppResult<String> {
    let proxy_entry = build_mihomo_proxy(node)?;

    let mode = match settings.proxy_mode {
        ProxyMode::Rule => "rule",
        ProxyMode::Global => "global",
        ProxyMode::Direct => "direct",
    };

    let use_fakeip = settings.fakeip_enabled && settings.proxy_mode != ProxyMode::Direct;

    let mut root = Mapping::new();
    root.insert(
        Value::String("mixed-port".into()),
        Value::Number(settings.mixed_port.into()),
    );
    root.insert(
        Value::String("bind-address".into()),
        Value::String("127.0.0.1".into()),
    );
    root.insert(Value::String("allow-lan".into()), Value::Bool(false));
    root.insert(Value::String("mode".into()), Value::String(mode.into()));
    root.insert(
        Value::String("log-level".into()),
        Value::String("warning".into()),
    );
    root.insert(
        Value::String("ipv6".into()),
        Value::Bool(settings.ipv6_enabled),
    );
    root.insert(
        Value::String("external-controller".into()),
        Value::String(format!("127.0.0.1:{}", clash_api_port)),
    );
    root.insert(
        Value::String("secret".into()),
        Value::String(clash_api_secret.to_string()),
    );
    root.insert(Value::String("unified-delay".into()), Value::Bool(true));
    root.insert(Value::String("geodata-mode".into()), Value::Bool(true));

    let mut dns = Mapping::new();
    dns.insert(Value::String("enable".into()), Value::Bool(true));
    dns.insert(
        Value::String("ipv6".into()),
        Value::Bool(settings.ipv6_enabled),
    );
    dns.insert(
        Value::String("listen".into()),
        Value::String("127.0.0.1:1053".into()),
    );
    dns.insert(
        Value::String("enhanced-mode".into()),
        Value::String(if use_fakeip { "fake-ip" } else { "redir-host" }.into()),
    );
    dns.insert(
        Value::String("fake-ip-range".into()),
        Value::String("198.18.0.1/16".into()),
    );
    dns.insert(
        Value::String("default-nameserver".into()),
        Value::Sequence(vec![
            Value::String("223.5.5.5".into()),
            Value::String("119.29.29.29".into()),
        ]),
    );
    dns.insert(
        Value::String("nameserver".into()),
        Value::Sequence(vec![Value::String(
            if settings.proxy_mode == ProxyMode::Direct {
                settings.cn_dns.clone()
            } else {
                settings.remote_dns.clone()
            },
        )]),
    );
    dns.insert(
        Value::String("direct-nameserver".into()),
        Value::Sequence(vec![Value::String(settings.cn_dns.clone())]),
    );
    let mut ns_policy = Mapping::new();
    ns_policy.insert(
        Value::String("geosite:cn,private".into()),
        Value::String(settings.cn_dns.clone()),
    );
    dns.insert(
        Value::String("nameserver-policy".into()),
        Value::Mapping(ns_policy),
    );
    root.insert(Value::String("dns".into()), Value::Mapping(dns));

    if settings.tun_enabled {
        let mut tun = Mapping::new();
        tun.insert(Value::String("enable".into()), Value::Bool(true));
        tun.insert(Value::String("stack".into()), Value::String("mixed".into()));
        tun.insert(Value::String("auto-route".into()), Value::Bool(true));
        tun.insert(
            Value::String("auto-detect-interface".into()),
            Value::Bool(true),
        );
        tun.insert(Value::String("strict-route".into()), Value::Bool(true));
        tun.insert(
            Value::String("dns-hijack".into()),
            Value::Sequence(vec![Value::String("any:53".into())]),
        );
        root.insert(Value::String("tun".into()), Value::Mapping(tun));
    }

    root.insert(
        Value::String("proxies".into()),
        Value::Sequence(vec![proxy_entry]),
    );

    let mut group = Mapping::new();
    group.insert(Value::String("name".into()), Value::String("PROXY".into()));
    group.insert(Value::String("type".into()), Value::String("select".into()));
    group.insert(
        Value::String("proxies".into()),
        Value::Sequence(vec![
            Value::String("active-node".into()),
            Value::String("DIRECT".into()),
        ]),
    );
    root.insert(
        Value::String("proxy-groups".into()),
        Value::Sequence(vec![Value::Mapping(group)]),
    );

    // User-defined rules are placed above the built-in geo rules so they win
    // (Clash rules are evaluated top-down). LAN private traffic stays first.
    let (direct_domains, direct_cidrs) =
        crate::config_gen::split_rule_entries(&settings.direct_rules);
    let (proxy_domains, proxy_cidrs) =
        crate::config_gen::split_rule_entries(&settings.proxy_rules);

    let mut rules: Vec<Value> = vec![Value::String(
        "GEOIP,PRIVATE,DIRECT,no-resolve".into(),
    )];
    for domain in &direct_domains {
        rules.push(Value::String(format!(
            "DOMAIN-SUFFIX,{},DIRECT",
            domain
        )));
    }
    for cidr in &direct_cidrs {
        rules.push(Value::String(format!(
            "IP-CIDR,{},DIRECT,no-resolve",
            cidr
        )));
    }
    for domain in &proxy_domains {
        rules.push(Value::String(format!(
            "DOMAIN-SUFFIX,{},PROXY",
            domain
        )));
    }
    for cidr in &proxy_cidrs {
        rules.push(Value::String(format!(
            "IP-CIDR,{},PROXY,no-resolve",
            cidr
        )));
    }
    rules.push(Value::String("GEOSITE,CN,DIRECT".into()));
    rules.push(Value::String("GEOIP,CN,DIRECT,no-resolve".into()));
    rules.push(Value::String("MATCH,PROXY".into()));
    root.insert(Value::String("rules".into()), Value::Sequence(rules));

    Ok(serde_yaml::to_string(&Value::Mapping(root))?)
}

fn build_mihomo_proxy(node: &ProxyNode) -> AppResult<Value> {
    let mut m = Mapping::new();
    let (k, v) = kv("name", Value::String("active-node".into()));
    m.insert(k, v);
    m.insert(
        Value::String("server".into()),
        Value::String(node.server.clone()),
    );
    m.insert(
        Value::String("port".into()),
        Value::Number(node.port.into()),
    );

    let enable_udp = if node.protocol == "snell" {
        node.snell_version.unwrap_or(4) >= 4
    } else {
        true
    };
    m.insert(Value::String("udp".into()), Value::Bool(enable_udp));

    let mihomo_type = match node.protocol.as_str() {
        "shadowsocks" => "ss",
        other => other,
    };
    m.insert(
        Value::String("type".into()),
        Value::String(mihomo_type.into()),
    );

    match node.protocol.as_str() {
        "vless" => {
            m.insert(
                Value::String("uuid".into()),
                Value::String(
                    node.uuid
                        .clone()
                        .ok_or_else(|| AppError::InvalidConfig("VLESS 缺少 UUID".into()))?,
                ),
            );
            if let Some(flow) = &node.flow {
                m.insert(Value::String("flow".into()), Value::String(flow.clone()));
            }
        }
        "snell" => {
            m.insert(
                Value::String("psk".into()),
                Value::String(
                    node.password
                        .clone()
                        .ok_or_else(|| AppError::InvalidConfig("Snell 缺少 PSK".into()))?,
                ),
            );
            m.insert(
                Value::String("version".into()),
                Value::Number((node.snell_version.unwrap_or(4)).into()),
            );
            if let Some(obfs) = &node.obfs {
                let mut opts = Mapping::new();
                opts.insert(Value::String("mode".into()), Value::String(obfs.clone()));
                if let Some(h) = &node.transport_host {
                    opts.insert(Value::String("host".into()), Value::String(h.clone()));
                }
                m.insert(Value::String("obfs-opts".into()), Value::Mapping(opts));
            }
        }
        "shadowquic" => {
            m.insert(
                Value::String("username".into()),
                Value::String(node.uuid.clone().unwrap_or_default()),
            );
            m.insert(
                Value::String("password".into()),
                Value::String(node.password.clone().unwrap_or_default()),
            );
        }
        "hysteria2" | "anytls" | "trojan" => {
            m.insert(
                Value::String("password".into()),
                Value::String(
                    node.password
                        .clone()
                        .ok_or_else(|| AppError::InvalidConfig("缺少密码".into()))?,
                ),
            );
            if let Some(obfs) = &node.obfs {
                m.insert(Value::String("obfs".into()), Value::String(obfs.clone()));
            }
            if let Some(op) = &node.obfs_password {
                m.insert(
                    Value::String("obfs-password".into()),
                    Value::String(op.clone()),
                );
            }
        }
        "tuic" => {
            m.insert(
                Value::String("uuid".into()),
                Value::String(node.uuid.clone().unwrap_or_default()),
            );
            m.insert(
                Value::String("password".into()),
                Value::String(node.password.clone().unwrap_or_default()),
            );
            m.insert(
                Value::String("congestion-controller".into()),
                Value::String(
                    node.congestion_control
                        .clone()
                        .unwrap_or_else(|| "bbr".into()),
                ),
            );
        }
        "shadowsocks" => {
            m.insert(
                Value::String("cipher".into()),
                Value::String(
                    node.cipher
                        .clone()
                        .unwrap_or_else(|| "2022-blake3-aes-128-gcm".into()),
                ),
            );
            m.insert(
                Value::String("password".into()),
                Value::String(node.password.clone().unwrap_or_default()),
            );
        }
        "vmess" => {
            m.insert(
                Value::String("uuid".into()),
                Value::String(node.uuid.clone().unwrap_or_default()),
            );
            m.insert(Value::String("alterId".into()), Value::Number(0.into()));
            m.insert(
                Value::String("cipher".into()),
                Value::String(node.cipher.clone().unwrap_or_else(|| "auto".into())),
            );
        }
        _ => {}
    }

    if let Some(tls) = &node.tls {
        m.insert(Value::String("tls".into()), Value::Bool(true));
        if let Some(sni) = &node.sni {
            m.insert(
                Value::String("servername".into()),
                Value::String(sni.clone()),
            );
            m.insert(Value::String("sni".into()), Value::String(sni.clone()));
        }
        if let Some(fp) = &node.fingerprint {
            m.insert(
                Value::String("client-fingerprint".into()),
                Value::String(fp.clone()),
            );
        }
        m.insert(
            Value::String("skip-cert-verify".into()),
            Value::Bool(node.allow_insecure),
        );
        if tls == "reality" {
            if let Some(r) = &node.reality {
                let mut ro = Mapping::new();
                ro.insert(
                    Value::String("public-key".into()),
                    Value::String(r.public_key.clone()),
                );
                ro.insert(
                    Value::String("short-id".into()),
                    Value::String(r.short_id.clone()),
                );
                m.insert(Value::String("reality-opts".into()), Value::Mapping(ro));
            }
        }
    }

    if let Some(tr) = &node.transport {
        m.insert(Value::String("network".into()), Value::String(tr.clone()));
        if tr == "ws" {
            let mut ws = Mapping::new();
            ws.insert(
                Value::String("path".into()),
                Value::String(node.transport_path.clone().unwrap_or_else(|| "/".into())),
            );
            if let Some(h) = &node.transport_host {
                let mut headers = Mapping::new();
                headers.insert(Value::String("Host".into()), Value::String(h.clone()));
                ws.insert(Value::String("headers".into()), Value::Mapping(headers));
            }
            m.insert(Value::String("ws-opts".into()), Value::Mapping(ws));
        } else if tr == "grpc" {
            let mut grpc = Mapping::new();
            grpc.insert(
                Value::String("grpc-service-name".into()),
                Value::String(node.service_name.clone().unwrap_or_default()),
            );
            m.insert(Value::String("grpc-opts".into()), Value::Mapping(grpc));
        }
    }

    Ok(Value::Mapping(m))
}
