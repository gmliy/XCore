use crate::error::AppResult;
use crate::models::{ProxyNode, RealityConfig, SourceFormat};
use serde_json::Value;
use std::collections::HashMap;
use uuid::Uuid;

const SKIP_TYPES: &[&str] = &["direct", "block", "dns", "selector", "urltest"];

pub fn parse_singbox_json(json_str: &str, subscription_id: Option<&str>) -> AppResult<Vec<ProxyNode>> {
    let root: Value = serde_json::from_str(json_str)?;
    let Some(outbounds) = root.get("outbounds").and_then(Value::as_array) else {
        return Ok(vec![]);
    };

    let mut nodes = Vec::new();
    for ob in outbounds {
        let Some(ob_type) = ob.get("type").and_then(Value::as_str) else { continue };
        if SKIP_TYPES.contains(&ob_type) {
            continue;
        }
        let Some(server) = ob.get("server").and_then(Value::as_str) else { continue };
        let Some(port) = ob.get("server_port").and_then(Value::as_u64) else { continue };
        let name = ob
            .get("tag")
            .and_then(Value::as_str)
            .unwrap_or(server)
            .to_string();

        let tls_obj = ob.get("tls");
        let reality = tls_obj
            .and_then(|t| t.get("reality"))
            .filter(|r| r.get("enabled").and_then(Value::as_bool).unwrap_or(false))
            .map(|r| RealityConfig {
                public_key: r
                    .get("public_key")
                    .and_then(Value::as_str)
                    .unwrap_or_default()
                    .to_string(),
                short_id: r
                    .get("short_id")
                    .and_then(Value::as_str)
                    .unwrap_or_default()
                    .to_string(),
                spider_x: None,
            });

        let tls = if reality.is_some() {
            Some("reality".to_string())
        } else if tls_obj
            .and_then(|t| t.get("enabled"))
            .and_then(Value::as_bool)
            .unwrap_or(false)
        {
            Some("tls".to_string())
        } else {
            None
        };

        let transport_obj = ob.get("transport");
        let transport = transport_obj
            .and_then(|t| t.get("type"))
            .and_then(Value::as_str)
            .map(str::to_string);

        nodes.push(ProxyNode {
            id: Uuid::new_v4().to_string(),
            name,
            protocol: ob_type.to_string(),
            server: server.to_string(),
            port: port as u16,
            uuid: ob.get("uuid").and_then(Value::as_str).map(str::to_string),
            password: ob.get("password").and_then(Value::as_str).map(str::to_string),
            cipher: ob
                .get("method")
                .or_else(|| ob.get("security"))
                .and_then(Value::as_str)
                .map(str::to_string),
            flow: ob.get("flow").and_then(Value::as_str).map(str::to_string),
            transport,
            transport_path: transport_obj
                .and_then(|t| t.get("path"))
                .and_then(Value::as_str)
                .map(str::to_string),
            transport_host: transport_obj
                .and_then(|t| t.get("headers"))
                .and_then(|h| h.get("Host"))
                .and_then(Value::as_str)
                .map(str::to_string),
            transport_mode: None,
            service_name: transport_obj
                .and_then(|t| t.get("service_name"))
                .and_then(Value::as_str)
                .map(str::to_string),
            tls,
            sni: tls_obj
                .and_then(|t| t.get("server_name"))
                .and_then(Value::as_str)
                .map(str::to_string),
            fingerprint: tls_obj
                .and_then(|t| t.get("utls"))
                .and_then(|u| u.get("fingerprint"))
                .and_then(Value::as_str)
                .map(str::to_string),
            alpn: tls_obj
                .and_then(|t| t.get("alpn"))
                .and_then(Value::as_array)
                .map(|arr| {
                    arr.iter()
                        .filter_map(Value::as_str)
                        .map(str::to_string)
                        .collect()
                })
                .unwrap_or_default(),
            allow_insecure: tls_obj
                .and_then(|t| t.get("insecure"))
                .and_then(Value::as_bool)
                .unwrap_or(false),
            reality,
            obfs: ob
                .get("obfs")
                .and_then(|o| o.get("type"))
                .and_then(Value::as_str)
                .map(str::to_string),
            obfs_password: ob
                .get("obfs")
                .and_then(|o| o.get("password"))
                .and_then(Value::as_str)
                .map(str::to_string),
            congestion_control: ob
                .get("congestion_control")
                .and_then(Value::as_str)
                .map(str::to_string),
            snell_version: None,
            extra: HashMap::new(),
            subscription_id: subscription_id.map(str::to_string),
            source_format: SourceFormat::Singbox,
            latency_ms: None,
            country_code: None,
        });
    }
    Ok(nodes)
}
