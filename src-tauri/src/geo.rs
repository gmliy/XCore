//! Node country-code resolution (best-effort, never blocks the main flow).
//!
//! Layer 1 (instant): match node-name keywords, ISO country codes and
//! regional-indicator flag emoji embedded in subscription names.
//! Layer 2 (async): for bare-IP servers layer 1 cannot resolve, query IP
//! geolocation (HTTPS, 2s timeout, small concurrency cap) and cache the
//! result onto the persisted node. Nothing sensitive is ever logged here.

use crate::models::ProxyNode;
use std::net::IpAddr;
use std::time::Duration;
use tokio::sync::Semaphore;

/// Cap on concurrent geolocation lookups so bulk imports stay polite to the
/// free-tier provider.
static GEO_SEMAPHORE: Semaphore = Semaphore::const_new(4);

/// ISO codes matched as boundary-protected tokens inside node names / server
/// hosts (e.g. "HK-01", "us04.relay.example"). Ambiguous short words (IN, IT,
/// MY, NO, AT, ...) are deliberately excluded here; those countries are
/// covered by the unambiguous phrase table below. "UK" aliases to "GB".
const TOKEN_CODES: &[(&str, &str)] = &[
    ("HK", "HK"),
    ("MO", "MO"),
    ("TW", "TW"),
    ("JP", "JP"),
    ("KR", "KR"),
    ("SG", "SG"),
    ("US", "US"),
    ("UK", "GB"),
    ("CA", "CA"),
    ("GB", "GB"),
    ("DE", "DE"),
    ("FR", "FR"),
    ("NL", "NL"),
    ("CH", "CH"),
    ("SE", "SE"),
    ("AU", "AU"),
    ("NZ", "NZ"),
    ("TR", "TR"),
    ("RU", "RU"),
    ("AE", "AE"),
    ("BR", "BR"),
    ("ID", "ID"),
    ("TH", "TH"),
    ("VN", "VN"),
    ("PH", "PH"),
    ("MX", "MX"),
    ("PL", "PL"),
    ("ES", "ES"),
    ("FI", "FI"),
    ("DK", "DK"),
    ("IE", "IE"),
    ("IL", "IL"),
    ("PT", "PT"),
    ("GR", "GR"),
    ("CZ", "CZ"),
    ("UA", "UA"),
    ("ZA", "ZA"),
];

/// Unambiguous phrases (lowercase; matched as substrings of the combined
/// lowercased node name + server host).
const PHRASES: &[(&str, &str)] = &[
    ("hong kong", "HK"),
    ("hongkong", "HK"),
    ("hkg", "HK"),
    ("香港", "HK"),
    ("taipei", "TW"),
    ("taiwan", "TW"),
    ("台北", "TW"),
    ("臺北", "TW"),
    ("高雄", "TW"),
    ("新竹", "TW"),
    ("tokyo", "JP"),
    ("osaka", "JP"),
    ("japan", "JP"),
    ("日本", "JP"),
    ("东京", "JP"),
    ("東京", "JP"),
    ("大阪", "JP"),
    ("seoul", "KR"),
    ("korea", "KR"),
    ("韩国", "KR"),
    ("首尔", "KR"),
    ("首爾", "KR"),
    ("singapore", "SG"),
    ("sgp", "SG"),
    ("新加坡", "SG"),
    ("狮城", "SG"),
    ("los angeles", "US"),
    ("seattle", "US"),
    ("chicago", "US"),
    ("silicon valley", "US"),
    ("united states", "US"),
    ("america", "US"),
    ("usa", "US"),
    ("美国", "US"),
    ("洛杉矶", "US"),
    ("西雅图", "US"),
    ("芝加哥", "US"),
    ("硅谷", "US"),
    ("纽约", "US"),
    ("达拉斯", "US"),
    ("圣何塞", "US"),
    ("london", "GB"),
    ("united kingdom", "GB"),
    ("britain", "GB"),
    ("英国", "GB"),
    ("伦敦", "GB"),
    ("曼彻斯特", "GB"),
    ("frankfurt", "DE"),
    ("germany", "DE"),
    ("德国", "DE"),
    ("法兰克福", "DE"),
    ("柏林", "DE"),
    ("paris", "FR"),
    ("france", "FR"),
    ("法国", "FR"),
    ("巴黎", "FR"),
    ("amsterdam", "NL"),
    ("netherlands", "NL"),
    ("荷兰", "NL"),
    ("milan", "IT"),
    ("italy", "IT"),
    ("意大利", "IT"),
    ("米兰", "IT"),
    ("sydney", "AU"),
    ("melbourne", "AU"),
    ("australia", "AU"),
    ("澳大利亚", "AU"),
    ("澳洲", "AU"),
    ("悉尼", "AU"),
    ("墨尔本", "AU"),
    ("toronto", "CA"),
    ("vancouver", "CA"),
    ("canada", "CA"),
    ("加拿大", "CA"),
    ("多伦多", "CA"),
    ("温哥华", "CA"),
    ("istanbul", "TR"),
    ("turkey", "TR"),
    ("土耳其", "TR"),
    ("moscow", "RU"),
    ("russia", "RU"),
    ("俄罗斯", "RU"),
    ("莫斯科", "RU"),
    ("dubai", "AE"),
    ("阿联酋", "AE"),
    ("brazil", "BR"),
    ("巴西", "BR"),
    ("圣保罗", "BR"),
    ("jakarta", "ID"),
    ("indonesia", "ID"),
    ("印尼", "ID"),
    ("印度尼西亚", "ID"),
    ("雅加达", "ID"),
    ("bangkok", "TH"),
    ("thailand", "TH"),
    ("泰国", "TH"),
    ("曼谷", "TH"),
    ("vietnam", "VN"),
    ("越南", "VN"),
    ("manila", "PH"),
    ("philippines", "PH"),
    ("菲律宾", "PH"),
    ("mexico", "MX"),
    ("墨西哥", "MX"),
    ("mumbai", "IN"),
    ("india", "IN"),
    ("印度", "IN"),
    ("孟买", "IN"),
    ("kuala lumpur", "MY"),
    ("malaysia", "MY"),
    ("马来西亚", "MY"),
    ("吉隆坡", "MY"),
    ("china", "CN"),
    ("中国", "CN"),
    ("北京", "CN"),
    ("上海", "CN"),
    ("广州", "CN"),
    ("深圳", "CN"),
    ("沪", "CN"),
    ("south africa", "ZA"),
    ("南非", "ZA"),
    ("ukraine", "UA"),
    ("乌克兰", "UA"),
    ("poland", "PL"),
    ("波兰", "PL"),
    ("zurich", "CH"),
    ("switzerland", "CH"),
    ("瑞士", "CH"),
    ("苏黎世", "CH"),
    ("stockholm", "SE"),
    ("sweden", "SE"),
    ("瑞典", "SE"),
    ("madrid", "ES"),
    ("spain", "ES"),
    ("西班牙", "ES"),
    ("helsinki", "FI"),
    ("finland", "FI"),
    ("芬兰", "FI"),
    ("copenhagen", "DK"),
    ("denmark", "DK"),
    ("丹麦", "DK"),
    ("new zealand", "NZ"),
    ("新西兰", "NZ"),
    ("dublin", "IE"),
    ("ireland", "IE"),
    ("爱尔兰", "IE"),
    ("israel", "IL"),
    ("以色列", "IL"),
    ("portugal", "PT"),
    ("葡萄牙", "PT"),
    ("greece", "GR"),
    ("希腊", "GR"),
    ("prague", "CZ"),
    ("czech", "CZ"),
    ("捷克", "CZ"),
];

/// True when `host` is a bare IPv4/IPv6 literal (as opposed to a domain).
pub fn is_bare_ip(host: &str) -> bool {
    host.parse::<IpAddr>().is_ok()
}

/// Decode a regional-indicator flag emoji pair ("🇭🇰" → "HK") if present.
fn regional_indicator_country(text: &str) -> Option<String> {
    let mut iter = text.chars().peekable();
    while let Some(c1) = iter.next() {
        if (0x1F1E6..=0x1F1FF).contains(&(c1 as u32)) {
            match iter.peek() {
                Some(&c2) if (0x1F1E6..=0x1F1FF).contains(&(c2 as u32)) => {
                    iter.next();
                    let a = (c1 as u32 - 0x1F1E6 + u32::from(b'A')) as u8 as char;
                    let b = (c2 as u32 - 0x1F1E6 + u32::from(b'A')) as u8 as char;
                    return Some(format!("{a}{b}"));
                }
                _ => continue,
            }
        }
    }
    None
}

/// Boundary-protected token search: `token` must not be glued to other ASCII
/// letters on either side (CJK bytes count as boundaries).
fn contains_code_token(text_lower: &str, token: &str) -> bool {
    let h = text_lower.as_bytes();
    let t = token.as_bytes();
    if h.len() < t.len() {
        return false;
    }
    for i in 0..=(h.len() - t.len()) {
        if h[i..i + t.len()].eq_ignore_ascii_case(t) {
            let before_ok = i == 0 || !h[i - 1].is_ascii_alphabetic();
            let after_ok = i + t.len() >= h.len() || !h[i + t.len()].is_ascii_alphabetic();
            if before_ok && after_ok {
                return true;
            }
        }
    }
    false
}

/// Layer 1: resolve a country code instantly from the node name / server.
pub fn detect_country(name: &str, server: &str) -> Option<String> {
    if let Some(code) = regional_indicator_country(name) {
        return Some(code);
    }
    let combined = format!("{} {}", name.to_lowercase(), server.to_lowercase());
    for (phrase, code) in PHRASES {
        if combined.contains(phrase) {
            return Some((*code).to_string());
        }
    }
    for (token, code) in TOKEN_CODES {
        if contains_code_token(&combined, token) {
            return Some((*code).to_string());
        }
    }
    None
}

/// Apply instant name-based detection to nodes missing a country code.
pub fn apply_name_detection(nodes: &mut [ProxyNode]) {
    for node in nodes.iter_mut() {
        if node.country_code.is_none() {
            node.country_code = detect_country(&node.name, &node.server);
        }
    }
}

/// Layer 2: async IP-geolocation fallback (ipinfo.io over HTTPS, 2s timeout).
/// Best-effort: any failure yields `None` and the UI keeps the globe icon.
pub async fn lookup_country_by_ip(ip: &str) -> Option<String> {
    let _permit = GEO_SEMAPHORE.acquire().await.ok()?;
    let client = reqwest::Client::builder()
        .user_agent("XCore/1.0")
        .connect_timeout(Duration::from_secs(2))
        .timeout(Duration::from_secs(2))
        .build()
        .ok()?;
    let response = client
        .get(format!("https://ipinfo.io/{}/json", ip))
        .send()
        .await
        .ok()?;
    if !response.status().is_success() {
        return None;
    }
    let value: serde_json::Value = response.json().await.ok()?;
    let code = value.get("country")?.as_str()?;
    if code.len() != 2 || !code.chars().all(|c| c.is_ascii_alphabetic()) {
        return None;
    }
    Some(code.to_ascii_uppercase())
}