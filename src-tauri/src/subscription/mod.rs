pub mod clash;
pub mod singbox_sub;
pub mod uri;

use crate::error::{AppError, AppResult};
use crate::models::{ProxyNode, SourceFormat};
use base64::engine::general_purpose::{STANDARD, STANDARD_NO_PAD, URL_SAFE, URL_SAFE_NO_PAD};
use base64::Engine;

pub struct ParsedSubscription {
    pub format: SourceFormat,
    pub nodes: Vec<ProxyNode>,
    pub raw_clash_yaml: Option<String>,
}

pub async fn fetch_subscription_text(url: &str) -> AppResult<String> {
    let client = reqwest::Client::builder()
        .user_agent("XCore/1.0 (sing-box 1.12; clash-verge; mihomo)")
        .timeout(std::time::Duration::from_secs(20))
        .build()?;
    let resp = client.get(url).send().await?;
    if !resp.status().is_success() {
        return Err(AppError::Subscription(format!(
            "HTTP 状态异常: {}",
            resp.status()
        )));
    }
    Ok(resp.text().await?)
}

pub fn parse_subscription_content(
    raw: &str,
    subscription_id: Option<&str>,
) -> AppResult<ParsedSubscription> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err(AppError::Subscription("订阅内容为空".to_string()));
    }

    // 1. sing-box JSON detection
    if trimmed.starts_with('{') {
        if let Ok(nodes) = singbox_sub::parse_singbox_json(trimmed, subscription_id) {
            if !nodes.is_empty() {
                return Ok(ParsedSubscription {
                    format: SourceFormat::Singbox,
                    nodes,
                    raw_clash_yaml: None,
                });
            }
        }
    }

    // 2. Clash / Mihomo YAML detection
    if trimmed.contains("proxies:") {
        if let Ok(nodes) = clash::parse_clash_yaml(trimmed, subscription_id) {
            if !nodes.is_empty() {
                return Ok(ParsedSubscription {
                    format: SourceFormat::Clash,
                    nodes,
                    raw_clash_yaml: Some(trimmed.to_string()),
                });
            }
        }
    }

    // 3. Base64-encoded or plain multi-line URI list
    let decoded = decode_maybe_base64(trimmed).unwrap_or_else(|| trimmed.to_string());
    let nodes = uri::parse_uri_list(&decoded, subscription_id);
    if !nodes.is_empty() {
        return Ok(ParsedSubscription {
            format: SourceFormat::Uri,
            nodes,
            raw_clash_yaml: None,
        });
    }

    Err(AppError::Subscription(
        "无法识别订阅格式（支持 sing-box JSON、Clash/Mihomo YAML 及 Base64 通用 URI）".to_string(),
    ))
}

pub fn decode_maybe_base64(input: &str) -> Option<String> {
    let compact: String = input.chars().filter(|c| !c.is_whitespace()).collect();
    if compact.contains("://") {
        return None;
    }
    for engine in [&STANDARD, &STANDARD_NO_PAD, &URL_SAFE, &URL_SAFE_NO_PAD] {
        if let Ok(bytes) = engine.decode(&compact) {
            if let Ok(text) = String::from_utf8(bytes) {
                if text.contains("://") {
                    return Some(text);
                }
            }
        }
    }
    None
}
