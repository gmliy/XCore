use rand::RngCore;
use regex::Regex;
use sha2::{Digest, Sha256};
use std::path::Path;
use std::sync::OnceLock;
use url::Url;

pub fn generate_clash_api_secret() -> String {
    let mut bytes = [0u8; 32];
    rand::thread_rng().fill_bytes(&mut bytes);
    hex::encode(bytes)
}

pub fn mask_subscription_url(raw: &str) -> String {
    if raw == "local://imported" {
        return raw.to_string();
    }
    match Url::parse(raw) {
        Ok(u) => {
            let host = u.host_str().unwrap_or("unknown");
            format!("{}://{}/***", u.scheme(), host)
        }
        Err(_) => "***".to_string(),
    }
}

pub fn redact_sensitive_text(input: &str) -> String {
    static UUID_RE: OnceLock<Regex> = OnceLock::new();
    static SECRET_KV_RE: OnceLock<Regex> = OnceLock::new();
    static URL_TOKEN_RE: OnceLock<Regex> = OnceLock::new();
    static BEARER_RE: OnceLock<Regex> = OnceLock::new();

    let uuid_re = UUID_RE.get_or_init(|| {
        Regex::new(r"(?i)[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}").unwrap()
    });
    let secret_kv_re = SECRET_KV_RE.get_or_init(|| {
        Regex::new(r#"(?i)("?(?:password|secret|uuid|psk|public_key|private_key|token|auth|obfs-password|key)"?\s*[:=]\s*"?)([^",\s\}]+)"#).unwrap()
    });
    let url_token_re = URL_TOKEN_RE.get_or_init(|| {
        Regex::new(r"(?i)(https?://[^/\s]+)/\S+").unwrap()
    });
    let bearer_re = BEARER_RE.get_or_init(|| {
        Regex::new(r"(?i)(Bearer\s+)[A-Za-z0-9._\-]+").unwrap()
    });

    let step1 = uuid_re.replace_all(input, "[REDACTED_UUID]");
    let step2 = secret_kv_re.replace_all(&step1, "${1}[REDACTED]");
    let step3 = bearer_re.replace_all(&step2, "${1}[REDACTED]");
    let step4 = url_token_re.replace_all(&step3, "${1}/[REDACTED_URL]");
    step4.into_owned()
}

pub fn sha256_file(path: &Path) -> std::io::Result<String> {
    let mut file = std::fs::File::open(path)?;
    let mut hasher = Sha256::new();
    std::io::copy(&mut file, &mut hasher)?;
    Ok(hex::encode(hasher.finalize()))
}

pub fn sha256_bytes(data: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(data);
    hex::encode(hasher.finalize())
}
