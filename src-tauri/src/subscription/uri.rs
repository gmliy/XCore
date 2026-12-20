use crate::models::{ProxyNode, RealityConfig, SourceFormat};
use base64::engine::general_purpose::{STANDARD, STANDARD_NO_PAD, URL_SAFE, URL_SAFE_NO_PAD};
use base64::Engine;
use serde_json::Value;
use std::collections::HashMap;
use url::Url;
use uuid::Uuid;

pub fn parse_uri_list(text: &str, subscription_id: Option<&str>) -> Vec<ProxyNode> {
    text.lines()
        .map(str::trim)
        .filter(|line| !line.is_empty() && !line.starts_with('#'))
        .filter_map(|line| parse_single_uri(line, subscription_id))
        .collect()
}

pub fn parse_single_uri(line: &str, subscription_id: Option<&str>) -> Option<ProxyNode> {
    let lower = line.to_ascii_lowercase();
    if lower.starts_with("vless://") {
        parse_vless(line, subscription_id)
    } else if lower.starts_with("hysteria2://") || lower.starts_with("hy2://") {
        parse_hysteria2(line, subscription_id)
    } else if lower.starts_with("anytls://") {
        parse_anytls(line, subscription_id)
    } else if lower.starts_with("tuic://") {
        parse_tuic(line, subscription_id)
    } else if lower.starts_with("trojan://") {
        parse_trojan(line, subscription_id)
    } else if lower.starts_with("ss://") {
        parse_shadowsocks(line, subscription_id)
    } else if lower.starts_with("vmess://") {
        parse_vmess(line, subscription_id)
    } else if lower.starts_with("snell://") {
        parse_snell(line, subscription_id)
    } else {
        None
    }
}

fn query_map(url: &Url) -> HashMap<String, String> {
    url.query_pairs()
        .map(|(k, v)| (k.to_string(), v.to_string()))
        .collect()
}

fn fragment_name(url: &Url, fallback: &str) -> String {
    url.fragment()
        .and_then(|f| urlencoding_decode(f))
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| fallback.to_string())
}

fn urlencoding_decode(s: &str) -> Option<String> {
    let mut out = Vec::with_capacity(s.len());
    let bytes = s.as_bytes();
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let Ok(hex_str) = std::str::from_utf8(&bytes[i + 1..i + 3]) {
                if let Ok(val) = u8::from_str_radix(hex_str, 16) {
                    out.push(val);
                    i += 3;
                    continue;
                }
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8(out).ok()
}

fn decode_b64_any(s: &str) -> Option<String> {
    let clean = s.trim();
    for engine in [&STANDARD, &STANDARD_NO_PAD, &URL_SAFE, &URL_SAFE_NO_PAD] {
        if let Ok(bytes) = engine.decode(clean) {
            if let Ok(text) = String::from_utf8(bytes) {
                return Some(text);
            }
        }
    }
    None
}

fn parse_vless(line: &str, sub_id: Option<&str>) -> Option<ProxyNode> {
    let url = Url::parse(line).ok()?;
    let server = url.host_str()?.to_string();
    let port = url.port().unwrap_or(443);
    let uuid = urlencoding_decode(url.username())?;
    let q = query_map(&url);
    let security = q.get("security").cloned().unwrap_or_else(|| "none".into());
    let transport = q.get("type").cloned().filter(|t| t != "tcp" && t != "raw");
    let reality = if security == "reality" {
        Some(RealityConfig {
            public_key: q.get("pbk").cloned().unwrap_or_default(),
            short_id: q.get("sid").cloned().unwrap_or_default(),
            spider_x: q.get("spx").cloned(),
        })
    } else {
        None
    };

    Some(ProxyNode {
        id: Uuid::new_v4().to_string(),
        name: fragment_name(&url, &format!("VLESS-{}", server)),
        protocol: "vless".to_string(),
        server,
        port,
        uuid: Some(uuid),
        password: None,
        cipher: None,
        flow: q.get("flow").cloned().filter(|f| !f.is_empty()),
        transport,
        transport_path: q.get("path").cloned(),
        transport_host: q.get("host").cloned(),
        transport_mode: q.get("mode").cloned(),
        service_name: q.get("serviceName").cloned(),
        tls: if security == "none" { None } else { Some(security) },
        sni: q.get("sni").cloned(),
        fingerprint: q.get("fp").cloned(),
        alpn: q
            .get("alpn")
            .map(|a| a.split(',').map(|s| s.trim().to_string()).filter(|s| !s.is_empty()).collect())
            .unwrap_or_default(),
        allow_insecure: q.get("allowInsecure").map(|v| v == "1" || v == "true").unwrap_or(false),
        reality,
        obfs: None,
        obfs_password: None,
        congestion_control: None,
        snell_version: None,
        extra: HashMap::new(),
        subscription_id: sub_id.map(str::to_string),
        source_format: SourceFormat::Uri,
        latency_ms: None,
        country_code: None,
    })
}

fn parse_hysteria2(line: &str, sub_id: Option<&str>) -> Option<ProxyNode> {
    let normalized = if line.to_ascii_lowercase().starts_with("hy2://") {
        format!("hysteria2://{}", &line[6..])
    } else {
        line.to_string()
    };
    let url = Url::parse(&normalized).ok()?;
    let server = url.host_str()?.to_string();
    let port = url.port().unwrap_or(443);
    let password = urlencoding_decode(url.username())?;
    let q = query_map(&url);

    Some(ProxyNode {
        id: Uuid::new_v4().to_string(),
        name: fragment_name(&url, &format!("Hy2-{}", server)),
        protocol: "hysteria2".to_string(),
        server,
        port,
        uuid: None,
        password: Some(password),
        cipher: None,
        flow: None,
        transport: Some("quic".to_string()),
        transport_path: None,
        transport_host: None,
        transport_mode: None,
        service_name: None,
        tls: Some("tls".to_string()),
        sni: q.get("sni").cloned(),
        fingerprint: None,
        alpn: vec!["h3".to_string()],
        allow_insecure: q.get("insecure").map(|v| v == "1" || v == "true").unwrap_or(false),
        reality: None,
        obfs: q.get("obfs").cloned().filter(|v| !v.is_empty()),
        obfs_password: q.get("obfs-password").cloned(),
        congestion_control: None,
        snell_version: None,
        extra: HashMap::new(),
        subscription_id: sub_id.map(str::to_string),
        source_format: SourceFormat::Uri,
        latency_ms: None,
        country_code: None,
    })
}

fn parse_anytls(line: &str, sub_id: Option<&str>) -> Option<ProxyNode> {
    let url = Url::parse(line).ok()?;
    let server = url.host_str()?.to_string();
    let port = url.port().unwrap_or(443);
    let password = urlencoding_decode(url.username())?;
    let q = query_map(&url);

    Some(ProxyNode {
        id: Uuid::new_v4().to_string(),
        name: fragment_name(&url, &format!("AnyTLS-{}", server)),
        protocol: "anytls".to_string(),
        server,
        port,
        uuid: None,
        password: Some(password),
        cipher: None,
        flow: None,
        transport: None,
        transport_path: None,
        transport_host: None,
        transport_mode: None,
        service_name: None,
        tls: Some("tls".to_string()),
        sni: q.get("sni").cloned(),
        fingerprint: q.get("fp").cloned(),
        alpn: q
            .get("alpn")
            .map(|a| a.split(',').map(|s| s.trim().to_string()).filter(|s| !s.is_empty()).collect())
            .unwrap_or_default(),
        allow_insecure: q.get("insecure").map(|v| v == "1" || v == "true").unwrap_or(false),
        reality: None,
        obfs: None,
        obfs_password: None,
        congestion_control: None,
        snell_version: None,
        extra: HashMap::new(),
        subscription_id: sub_id.map(str::to_string),
        source_format: SourceFormat::Uri,
        latency_ms: None,
        country_code: None,
    })
}

fn parse_tuic(line: &str, sub_id: Option<&str>) -> Option<ProxyNode> {
    let url = Url::parse(line).ok()?;
    let server = url.host_str()?.to_string();
    let port = url.port().unwrap_or(443);
    let uuid = urlencoding_decode(url.username())?;
    let password = url.password().and_then(urlencoding_decode).unwrap_or_default();
    let q = query_map(&url);

    Some(ProxyNode {
        id: Uuid::new_v4().to_string(),
        name: fragment_name(&url, &format!("TUIC-{}", server)),
        protocol: "tuic".to_string(),
        server,
        port,
        uuid: Some(uuid),
        password: Some(password),
        cipher: None,
        flow: None,
        transport: Some("quic".to_string()),
        transport_path: None,
        transport_host: None,
        transport_mode: None,
        service_name: None,
        tls: Some("tls".to_string()),
        sni: q.get("sni").cloned(),
        fingerprint: None,
        alpn: q
            .get("alpn")
            .map(|a| a.split(',').map(|s| s.trim().to_string()).filter(|s| !s.is_empty()).collect())
            .unwrap_or_else(|| vec!["h3".to_string()]),
        allow_insecure: q.get("allow_insecure").map(|v| v == "1" || v == "true").unwrap_or(false),
        reality: None,
        obfs: None,
        obfs_password: None,
        congestion_control: q.get("congestion_control").cloned().or_else(|| Some("bbr".into())),
        snell_version: None,
        extra: HashMap::new(),
        subscription_id: sub_id.map(str::to_string),
        source_format: SourceFormat::Uri,
        latency_ms: None,
        country_code: None,
    })
}

fn parse_trojan(line: &str, sub_id: Option<&str>) -> Option<ProxyNode> {
    let url = Url::parse(line).ok()?;
    let server = url.host_str()?.to_string();
    let port = url.port().unwrap_or(443);
    let password = urlencoding_decode(url.username())?;
    let q = query_map(&url);

    Some(ProxyNode {
        id: Uuid::new_v4().to_string(),
        name: fragment_name(&url, &format!("Trojan-{}", server)),
        protocol: "trojan".to_string(),
        server,
        port,
        uuid: None,
        password: Some(password),
        cipher: None,
        flow: None,
        transport: q.get("type").cloned().filter(|t| t != "tcp"),
        transport_path: q.get("path").cloned(),
        transport_host: q.get("host").cloned(),
        transport_mode: None,
        service_name: q.get("serviceName").cloned(),
        tls: Some("tls".to_string()),
        sni: q.get("sni").cloned().or_else(|| q.get("peer").cloned()),
        fingerprint: q.get("fp").cloned(),
        alpn: q
            .get("alpn")
            .map(|a| a.split(',').map(|s| s.trim().to_string()).filter(|s| !s.is_empty()).collect())
            .unwrap_or_default(),
        allow_insecure: q.get("allowInsecure").map(|v| v == "1" || v == "true").unwrap_or(false),
        reality: None,
        obfs: None,
        obfs_password: None,
        congestion_control: None,
        snell_version: None,
        extra: HashMap::new(),
        subscription_id: sub_id.map(str::to_string),
        source_format: SourceFormat::Uri,
        latency_ms: None,
        country_code: None,
    })
}

fn parse_shadowsocks(line: &str, sub_id: Option<&str>) -> Option<ProxyNode> {
    let without_scheme = &line[5..];
    let (main_part, frag) = match without_scheme.split_once('#') {
        Some((m, f)) => (m, urlencoding_decode(f).unwrap_or_default()),
        None => (without_scheme, String::new()),
    };
    let main_no_query = main_part.split('?').next().unwrap_or(main_part);

    let (method, password, server, port) = if let Some((userinfo, hostport)) = main_no_query.split_once('@') {
        let decoded_user = if userinfo.contains(':') {
            urlencoding_decode(userinfo).unwrap_or_else(|| userinfo.to_string())
        } else {
            decode_b64_any(userinfo)?
        };
        let (m, p) = decoded_user.split_once(':')?;
        let (host, port_str) = split_host_port(hostport)?;
        (m.to_string(), p.to_string(), host, port_str.parse::<u16>().ok()?)
    } else {
        let decoded = decode_b64_any(main_no_query)?;
        let (userinfo, hostport) = decoded.split_once('@')?;
        let (m, p) = userinfo.split_once(':')?;
        let (host, port_str) = split_host_port(hostport)?;
        (m.to_string(), p.to_string(), host, port_str.parse::<u16>().ok()?)
    };

    let name = if frag.is_empty() {
        format!("SS-{}", server)
    } else {
        frag
    };

    Some(ProxyNode {
        id: Uuid::new_v4().to_string(),
        name,
        protocol: "shadowsocks".to_string(),
        server,
        port,
        uuid: None,
        password: Some(password),
        cipher: Some(method),
        flow: None,
        transport: None,
        transport_path: None,
        transport_host: None,
        transport_mode: None,
        service_name: None,
        tls: None,
        sni: None,
        fingerprint: None,
        alpn: vec![],
        allow_insecure: false,
        reality: None,
        obfs: None,
        obfs_password: None,
        congestion_control: None,
        snell_version: None,
        extra: HashMap::new(),
        subscription_id: sub_id.map(str::to_string),
        source_format: SourceFormat::Uri,
        latency_ms: None,
        country_code: None,
    })
}

fn split_host_port(s: &str) -> Option<(String, &str)> {
    if let Some(rest) = s.strip_prefix('[') {
        let (host, port) = rest.split_once("]:")?;
        Some((host.to_string(), port))
    } else {
        let (host, port) = s.rsplit_once(':')?;
        Some((host.to_string(), port))
    }
}

fn parse_vmess(line: &str, sub_id: Option<&str>) -> Option<ProxyNode> {
    let decoded = decode_b64_any(&line[8..])?;
    let val: Value = serde_json::from_str(&decoded).ok()?;
    let server = val.get("add")?.as_str()?.to_string();
    let port = match val.get("port")? {
        Value::Number(n) => n.as_u64()? as u16,
        Value::String(s) => s.parse::<u16>().ok()?,
        _ => return None,
    };
    let uuid = val.get("id")?.as_str()?.to_string();
    let name = val
        .get("ps")
        .and_then(Value::as_str)
        .filter(|s| !s.is_empty())
        .unwrap_or(&server)
        .to_string();
    let net = val
        .get("net")
        .and_then(Value::as_str)
        .map(str::to_string)
        .filter(|s| s != "tcp");
    let tls = val
        .get("tls")
        .and_then(Value::as_str)
        .filter(|s| !s.is_empty() && *s != "none")
        .map(str::to_string);

    Some(ProxyNode {
        id: Uuid::new_v4().to_string(),
        name,
        protocol: "vmess".to_string(),
        server,
        port,
        uuid: Some(uuid),
        password: None,
        cipher: val
            .get("scy")
            .and_then(Value::as_str)
            .map(str::to_string)
            .or_else(|| Some("auto".into())),
        flow: None,
        transport: net,
        transport_path: val.get("path").and_then(Value::as_str).map(str::to_string),
        transport_host: val.get("host").and_then(Value::as_str).map(str::to_string),
        transport_mode: None,
        service_name: None,
        tls,
        sni: val.get("sni").and_then(Value::as_str).filter(|s| !s.is_empty()).map(str::to_string),
        fingerprint: val.get("fp").and_then(Value::as_str).filter(|s| !s.is_empty()).map(str::to_string),
        alpn: vec![],
        allow_insecure: false,
        reality: None,
        obfs: None,
        obfs_password: None,
        congestion_control: None,
        snell_version: None,
        extra: HashMap::new(),
        subscription_id: sub_id.map(str::to_string),
        source_format: SourceFormat::Uri,
        latency_ms: None,
        country_code: None,
    })
}

fn parse_snell(line: &str, sub_id: Option<&str>) -> Option<ProxyNode> {
    let url = Url::parse(line).ok()?;
    let server = url.host_str()?.to_string();
    let port = url.port().unwrap_or(443);
    let psk = urlencoding_decode(url.username())?;
    let q = query_map(&url);
    let version = q.get("version").and_then(|v| v.parse::<u8>().ok()).unwrap_or(4);

    Some(ProxyNode {
        id: Uuid::new_v4().to_string(),
        name: fragment_name(&url, &format!("Snell-{}", server)),
        protocol: "snell".to_string(),
        server,
        port,
        uuid: None,
        password: Some(psk),
        cipher: None,
        flow: None,
        transport: None,
        transport_path: None,
        transport_host: q.get("obfs-host").cloned(),
        transport_mode: None,
        service_name: None,
        tls: None,
        sni: None,
        fingerprint: None,
        alpn: vec![],
        allow_insecure: false,
        reality: None,
        obfs: q.get("obfs").cloned(),
        obfs_password: None,
        congestion_control: None,
        snell_version: Some(version),
        extra: HashMap::new(),
        subscription_id: sub_id.map(str::to_string),
        source_format: SourceFormat::Uri,
        latency_ms: None,
        country_code: None,
    })
}
