use crate::error::AppResult;
use crate::models::{ProxyNode, RealityConfig, SourceFormat};
use serde_yaml::Value;
use std::collections::HashMap;
use uuid::Uuid;

pub fn parse_clash_yaml(yaml_str: &str, subscription_id: Option<&str>) -> AppResult<Vec<ProxyNode>> {
    let root: Value = serde_yaml::from_str(yaml_str)?;
    let proxies = match root.get("proxies").and_then(Value::as_sequence) {
        Some(seq) => seq,
        None => return Ok(vec![]),
    };

    let mut nodes = Vec::new();
    for item in proxies {
        let Some(map) = item.as_mapping() else { continue };
        let get_str = |k: &str| -> Option<String> {
            map.get(Value::String(k.to_string()))
                .and_then(Value::as_str)
                .map(str::to_string)
        };
        let get_u16 = |k: &str| -> Option<u16> {
            map.get(Value::String(k.to_string()))
                .and_then(Value::as_u64)
                .map(|v| v as u16)
        };
        let get_bool = |k: &str| -> bool {
            map.get(Value::String(k.to_string()))
                .and_then(Value::as_bool)
                .unwrap_or(false)
        };

        let Some(raw_type) = get_str("type") else { continue };
        let protocol = match raw_type.to_ascii_lowercase().as_str() {
            "ss" => "shadowsocks".to_string(),
            "hy2" => "hysteria2".to_string(),
            other => other.to_string(),
        };
        let Some(server) = get_str("server") else { continue };
        let Some(port) = get_u16("port") else { continue };
        let name = get_str("name").unwrap_or_else(|| format!("{}-{}", protocol, server));

        let reality = map
            .get(Value::String("reality-opts".to_string()))
            .and_then(Value::as_mapping)
            .map(|r| RealityConfig {
                public_key: r
                    .get(Value::String("public-key".to_string()))
                    .and_then(Value::as_str)
                    .unwrap_or_default()
                    .to_string(),
                short_id: r
                    .get(Value::String("short-id".to_string()))
                    .and_then(Value::as_str)
                    .unwrap_or_default()
                    .to_string(),
                spider_x: None,
            });

        let tls = if reality.is_some() {
            Some("reality".to_string())
        } else if get_bool("tls") || matches!(protocol.as_str(), "trojan" | "hysteria2" | "tuic" | "anytls") {
            Some("tls".to_string())
        } else {
            None
        };

        let mut transport_path = None;
        let mut transport_host = None;
        let mut service_name = None;
        if let Some(ws) = map.get(Value::String("ws-opts".into())).and_then(Value::as_mapping) {
            transport_path = ws.get(Value::String("path".into())).and_then(Value::as_str).map(str::to_string);
            transport_host = ws
                .get(Value::String("headers".into()))
                .and_then(Value::as_mapping)
                .and_then(|h| h.get(Value::String("Host".into())))
                .and_then(Value::as_str)
                .map(str::to_string);
        }
        if let Some(grpc) = map.get(Value::String("grpc-opts".into())).and_then(Value::as_mapping) {
            service_name = grpc
                .get(Value::String("grpc-service-name".into()))
                .and_then(Value::as_str)
                .map(str::to_string);
        }

        let alpn = map
            .get(Value::String("alpn".into()))
            .and_then(Value::as_sequence)
            .map(|seq| {
                seq.iter()
                    .filter_map(Value::as_str)
                    .map(str::to_string)
                    .collect()
            })
            .unwrap_or_default();

        nodes.push(ProxyNode {
            id: Uuid::new_v4().to_string(),
            name,
            protocol,
            server,
            port,
            uuid: get_str("uuid"),
            password: get_str("password").or_else(|| get_str("psk")),
            cipher: get_str("cipher"),
            flow: get_str("flow"),
            transport: get_str("network").filter(|n| n != "tcp"),
            transport_path,
            transport_host,
            transport_mode: get_str("mode"),
            service_name,
            tls,
            sni: get_str("servername").or_else(|| get_str("sni")),
            fingerprint: get_str("client-fingerprint"),
            alpn,
            allow_insecure: get_bool("skip-cert-verify"),
            reality,
            obfs: get_str("obfs"),
            obfs_password: get_str("obfs-password"),
            congestion_control: get_str("congestion-controller"),
            snell_version: get_u16("version").map(|v| v as u8),
            extra: HashMap::new(),
            subscription_id: subscription_id.map(str::to_string),
            source_format: SourceFormat::Clash,
            latency_ms: None,
            country_code: None,
        });
    }
    Ok(nodes)
}
