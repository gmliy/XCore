pub mod mihomo;
pub mod singbox;
pub mod xray;

use crate::error::AppResult;
use crate::models::{AppSettings, CoreType, ProxyNode};
use std::path::Path;

pub struct GeneratedConfig {
    pub content: String,
    pub extension: &'static str,
    pub clash_api_port: Option<u16>,
    pub clash_api_secret: Option<String>,
}

pub fn generate_core_config(
    core: CoreType,
    node: &ProxyNode,
    settings: &AppSettings,
    ruleset_dir: &Path,
    clash_api_port: u16,
    clash_api_secret: &str,
    is_mobile: bool,
) -> AppResult<GeneratedConfig> {
    match core {
        CoreType::SingBox => {
            let content = singbox::build_singbox_config(
                node,
                settings,
                ruleset_dir,
                clash_api_port,
                clash_api_secret,
                is_mobile,
            )?;
            Ok(GeneratedConfig {
                content,
                extension: "json",
                clash_api_port: if is_mobile { None } else { Some(clash_api_port) },
                clash_api_secret: if is_mobile {
                    None
                } else {
                    Some(clash_api_secret.to_string())
                },
            })
        }
        CoreType::Mihomo => {
            let content = mihomo::build_mihomo_config(
                node,
                settings,
                clash_api_port,
                clash_api_secret,
            )?;
            Ok(GeneratedConfig {
                content,
                extension: "yaml",
                clash_api_port: Some(clash_api_port),
                clash_api_secret: Some(clash_api_secret.to_string()),
            })
        }
        CoreType::Xray => {
            let content = xray::build_xray_config(node, settings)?;
            Ok(GeneratedConfig {
                content,
                extension: "json",
                clash_api_port: None,
                clash_api_secret: None,
            })
        }
    }
}
