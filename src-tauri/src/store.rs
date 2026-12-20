use crate::error::AppResult;
use crate::models::{PersistedState, ProxyNode, StoredSubscription};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};

/// Internal persistence wrapper that retains credentials on disk (never serialized to IPC).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub(crate) struct DiskNode {
    id: String,
    name: String,
    protocol: String,
    server: String,
    port: u16,
    uuid: Option<String>,
    password: Option<String>,
    cipher: Option<String>,
    flow: Option<String>,
    transport: Option<String>,
    transport_path: Option<String>,
    transport_host: Option<String>,
    transport_mode: Option<String>,
    service_name: Option<String>,
    tls: Option<String>,
    sni: Option<String>,
    fingerprint: Option<String>,
    alpn: Vec<String>,
    allow_insecure: bool,
    reality: Option<crate::models::RealityConfig>,
    obfs: Option<String>,
    obfs_password: Option<String>,
    congestion_control: Option<String>,
    snell_version: Option<u8>,
    extra: HashMap<String, serde_json::Value>,
    subscription_id: Option<String>,
    source_format: crate::models::SourceFormat,
    latency_ms: Option<u32>,
    #[serde(default)]
    country_code: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub(crate) struct DiskState {
    settings: crate::models::AppSettings,
    subscriptions: Vec<StoredSubscription>,
    nodes: Vec<DiskNode>,
}

impl From<&ProxyNode> for DiskNode {
    fn from(n: &ProxyNode) -> Self {
        Self {
            id: n.id.clone(),
            name: n.name.clone(),
            protocol: n.protocol.clone(),
            server: n.server.clone(),
            port: n.port,
            uuid: n.uuid.clone(),
            password: n.password.clone(),
            cipher: n.cipher.clone(),
            flow: n.flow.clone(),
            transport: n.transport.clone(),
            transport_path: n.transport_path.clone(),
            transport_host: n.transport_host.clone(),
            transport_mode: n.transport_mode.clone(),
            service_name: n.service_name.clone(),
            tls: n.tls.clone(),
            sni: n.sni.clone(),
            fingerprint: n.fingerprint.clone(),
            alpn: n.alpn.clone(),
            allow_insecure: n.allow_insecure,
            reality: n.reality.clone(),
            obfs: n.obfs.clone(),
            obfs_password: n.obfs_password.clone(),
            congestion_control: n.congestion_control.clone(),
            snell_version: n.snell_version,
            extra: n.extra.clone(),
            subscription_id: n.subscription_id.clone(),
            source_format: n.source_format.clone(),
            latency_ms: n.latency_ms,
            country_code: n.country_code.clone(),
        }
    }
}

impl From<DiskNode> for ProxyNode {
    fn from(n: DiskNode) -> Self {
        Self {
            id: n.id,
            name: n.name,
            protocol: n.protocol,
            server: n.server,
            port: n.port,
            uuid: n.uuid,
            password: n.password,
            cipher: n.cipher,
            flow: n.flow,
            transport: n.transport,
            transport_path: n.transport_path,
            transport_host: n.transport_host,
            transport_mode: n.transport_mode,
            service_name: n.service_name,
            tls: n.tls,
            sni: n.sni,
            fingerprint: n.fingerprint,
            alpn: n.alpn,
            allow_insecure: n.allow_insecure,
            reality: n.reality,
            obfs: n.obfs,
            obfs_password: n.obfs_password,
            congestion_control: n.congestion_control,
            snell_version: n.snell_version,
            extra: n.extra,
            subscription_id: n.subscription_id,
            source_format: n.source_format,
            latency_ms: n.latency_ms,
            country_code: n.country_code,
        }
    }
}

pub struct StateStore {
    path: PathBuf,
}

impl StateStore {
    pub fn new(app_data_dir: &Path) -> Self {
        Self {
            path: app_data_dir.join("xcore_state.json"),
        }
    }

    pub fn load(&self) -> AppResult<PersistedState> {
        if !self.path.exists() {
            return Ok(PersistedState::default());
        }
        let raw = std::fs::read_to_string(&self.path)?;
        let disk: DiskState = serde_json::from_str(&raw)?;
        Ok(PersistedState {
            settings: disk.settings,
            subscriptions: disk.subscriptions,
            nodes: disk.nodes.into_iter().map(ProxyNode::from).collect(),
        })
    }

    pub fn save(&self, state: &PersistedState) -> AppResult<()> {
        if let Some(parent) = self.path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let disk = DiskState {
            settings: state.settings.clone(),
            subscriptions: state.subscriptions.clone(),
            nodes: state.nodes.iter().map(DiskNode::from).collect(),
        };
        let payload = serde_json::to_string_pretty(&disk)?;
        let tmp = self.path.with_extension("json.tmp");
        std::fs::write(&tmp, payload)?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = std::fs::set_permissions(&tmp, std::fs::Permissions::from_mode(0o600));
        }
        std::fs::rename(&tmp, &self.path)?;
        Ok(())
    }

    /// Serialize the complete state (settings, subscriptions with real URLs,
    /// nodes including credentials) for a user-initiated backup file.
    pub fn export_backup(state: &crate::models::PersistedState) -> AppResult<String> {
        let disk = DiskState {
            settings: state.settings.clone(),
            subscriptions: state.subscriptions.clone(),
            nodes: state.nodes.iter().map(DiskNode::from).collect(),
        };
        let backup = serde_json::json!({
            "backup_version": 1u32,
            "exported_at": chrono::Local::now().to_rfc3339(),
            "state": disk,
        });
        Ok(serde_json::to_string_pretty(&backup)?)
    }

    /// Parse a backup file (wrapped `{"state": ...}` or a bare disk state)
    /// back into a `PersistedState` ready to be stored and applied.
    pub fn parse_backup(raw: &str) -> AppResult<PersistedState> {
        let trimmed = raw.trim();
        if trimmed.is_empty() {
            return Err(crate::error::AppError::InvalidConfig(
                "备份文件内容为空".into(),
            ));
        }
        let value: serde_json::Value = serde_json::from_str(trimmed)?;
        let disk: DiskState = if let Some(inner) = value.get("state") {
            serde_json::from_value(inner.clone())?
        } else {
            serde_json::from_value(value)?
        };
        Ok(PersistedState {
            settings: disk.settings,
            subscriptions: disk.subscriptions,
            nodes: disk.nodes.into_iter().map(ProxyNode::from).collect(),
        })
    }
}
