#[cfg(not(any(target_os = "android", target_os = "ios")))]
pub mod downloader;
#[cfg(not(any(target_os = "android", target_os = "ios")))]
pub mod mihomo;
#[cfg(not(any(target_os = "android", target_os = "ios")))]
pub mod privilege;
#[cfg(not(any(target_os = "android", target_os = "ios")))]
pub mod singbox;
#[cfg(not(any(target_os = "android", target_os = "ios")))]
pub mod xray;

use crate::error::AppResult;
use crate::models::{CoreSelectionMode, CoreType, ProxyNode, SourceFormat};
#[cfg(not(any(target_os = "android", target_os = "ios")))]
use crate::error::AppError;
#[cfg(not(any(target_os = "android", target_os = "ios")))]
use async_trait::async_trait;
use std::path::{Path, PathBuf};
#[cfg(not(any(target_os = "android", target_os = "ios")))]
use tokio::sync::mpsc::UnboundedSender;

#[derive(Debug, Clone)]
pub struct CoreLogLine {
    pub level: String,
    pub source: String,
    pub message: String,
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
#[async_trait]
pub trait ProxyEngine: Send + Sync {
    fn core_type(&self) -> CoreType;
    fn binary_path(&self, bin_dir: &Path) -> PathBuf;
    fn config_dir(&self, base_dir: &Path) -> PathBuf;
    async fn validate_config(&self, bin_path: &Path, config_path: &Path) -> AppResult<()>;
    async fn start(
        &mut self,
        bin_path: &Path,
        config_path: &Path,
        log_tx: UnboundedSender<CoreLogLine>,
    ) -> AppResult<()>;
    async fn stop(&mut self) -> AppResult<()>;
    fn is_running(&mut self) -> bool;
}

/// Auto-selects the optimal proxy core based on node protocol, transport, and source format:
/// - Clash YAML or Snell / ShadowQUIC -> Mihomo
/// - XHTTP / SplitHTTP / mKCP -> Xray-core
/// - Everything else -> sing-box (>= 1.12)
pub fn resolve_core(selection: CoreSelectionMode, node: Option<&ProxyNode>) -> CoreType {
    match selection {
        CoreSelectionMode::SingBox => return CoreType::SingBox,
        CoreSelectionMode::Mihomo => return CoreType::Mihomo,
        CoreSelectionMode::Xray => return CoreType::Xray,
        CoreSelectionMode::Auto => {}
    }

    let Some(n) = node else {
        return CoreType::SingBox;
    };

    let proto = n.protocol.to_ascii_lowercase();
    let transport = n
        .transport
        .as_deref()
        .unwrap_or_default()
        .to_ascii_lowercase();

    if n.source_format == SourceFormat::Clash
        || proto == "snell"
        || proto == "shadowquic"
    {
        return CoreType::Mihomo;
    }

    if transport == "xhttp"
        || transport == "splithttp"
        || transport == "mkcp"
        || transport == "kcp"
    {
        return CoreType::Xray;
    }

    CoreType::SingBox
}

pub struct CoreManager {
    base_dir: PathBuf,
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    active_engine: Option<Box<dyn ProxyEngine>>,
    active_core: CoreType,
}

impl CoreManager {
    pub fn new(app_data_dir: &Path) -> Self {
        Self {
            base_dir: app_data_dir.to_path_buf(),
            #[cfg(not(any(target_os = "android", target_os = "ios")))]
            active_engine: None,
            active_core: CoreType::SingBox,
        }
    }

    pub fn bin_dir(&self) -> PathBuf {
        self.base_dir.join("cores")
    }

    pub fn ruleset_dir(&self) -> PathBuf {
        self.base_dir.join("rulesets")
    }

    pub fn active_core(&self) -> CoreType {
        self.active_core
    }

    pub fn is_running(&mut self) -> bool {
        #[cfg(not(any(target_os = "android", target_os = "ios")))]
        {
            self.active_engine
                .as_mut()
                .map(|e| e.is_running())
                .unwrap_or(false)
        }
        #[cfg(any(target_os = "android", target_os = "ios"))]
        {
            false
        }
    }

    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    fn build_engine(core: CoreType) -> Box<dyn ProxyEngine> {
        match core {
            CoreType::SingBox => Box::new(singbox::SingBoxEngine::new()),
            CoreType::Mihomo => Box::new(mihomo::MihomoEngine::new()),
            CoreType::Xray => Box::new(xray::XrayEngine::new()),
        }
    }

    /// Strict desktop switch flow:
    /// 1. Stop previous running engine and reap child process.
    /// 2. Write new config into core-isolated directory.
    /// 3. Validate config with native core validator (`sing-box check` / `mihomo -t` / `xray run -test`).
    /// 4. Start new engine.
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    pub async fn switch_and_start(
        &mut self,
        target_core: CoreType,
        config_content: &str,
        config_ext: &str,
        log_tx: UnboundedSender<CoreLogLine>,
    ) -> AppResult<()> {
        self.stop_active().await?;

        let mut engine = Self::build_engine(target_core);
        let bin_path = engine.binary_path(&self.bin_dir());
        if !bin_path.exists() {
            return Err(AppError::Core(format!(
                "内核 {:?} 尚未下载，请先在“内核引擎”页面按需下载并校验",
                target_core
            )));
        }

        let cfg_dir = engine.config_dir(&self.base_dir);
        std::fs::create_dir_all(&cfg_dir)?;
        let config_path = cfg_dir.join(format!("config.{}", config_ext));
        std::fs::write(&config_path, config_content)?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = std::fs::set_permissions(&config_path, std::fs::Permissions::from_mode(0o600));
        }

        engine.validate_config(&bin_path, &config_path).await?;
        engine.start(&bin_path, &config_path, log_tx).await?;

        self.active_core = target_core;
        self.active_engine = Some(engine);
        Ok(())
    }

    pub async fn stop_active(&mut self) -> AppResult<()> {
        #[cfg(not(any(target_os = "android", target_os = "ios")))]
        if let Some(mut engine) = self.active_engine.take() {
            engine.stop().await?;
        }
        Ok(())
    }
}
