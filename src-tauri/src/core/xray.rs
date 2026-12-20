use crate::core::{CoreLogLine, ProxyEngine};
use crate::error::{AppError, AppResult};
use crate::models::CoreType;
use crate::security::redact_sensitive_text;
use async_trait::async_trait;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::{Child, Command};
use tokio::sync::mpsc::UnboundedSender;

pub struct XrayEngine {
    child: Option<Child>,
}

impl XrayEngine {
    pub fn new() -> Self {
        Self { child: None }
    }
}

#[async_trait]
impl ProxyEngine for XrayEngine {
    fn core_type(&self) -> CoreType {
        CoreType::Xray
    }

    fn binary_path(&self, bin_dir: &Path) -> PathBuf {
        #[cfg(target_os = "windows")]
        let name = "xray.exe";
        #[cfg(not(target_os = "windows"))]
        let name = "xray";
        bin_dir.join("xray").join(name)
    }

    fn config_dir(&self, base_dir: &Path) -> PathBuf {
        base_dir.join("configs").join("xray")
    }

    async fn validate_config(&self, bin_path: &Path, config_path: &Path) -> AppResult<()> {
        let output = Command::new(bin_path)
            .arg("run")
            .arg("-test")
            .arg("-c")
            .arg(config_path)
            .output()
            .await?;

        if !output.status.success() {
            let err_text = String::from_utf8_lossy(&output.stderr);
            let out_text = String::from_utf8_lossy(&output.stdout);
            return Err(AppError::InvalidConfig(format!(
                "Xray 配置校验失败: {} {}",
                redact_sensitive_text(&err_text),
                redact_sensitive_text(&out_text)
            )));
        }
        Ok(())
    }

    async fn start(
        &mut self,
        bin_path: &Path,
        config_path: &Path,
        log_tx: UnboundedSender<CoreLogLine>,
    ) -> AppResult<()> {
        let mut cmd = Command::new(bin_path);
        cmd.arg("run")
            .arg("-c")
            .arg(config_path)
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .kill_on_drop(true);

        #[cfg(target_os = "windows")]
        cmd.creation_flags(0x08000000);

        let mut child = cmd.spawn()?;
        if let Some(stdout) = child.stdout.take() {
            let tx = log_tx.clone();
            tokio::spawn(async move {
                let mut lines = BufReader::new(stdout).lines();
                while let Ok(Some(line)) = lines.next_line().await {
                    let _ = tx.send(CoreLogLine {
                        level: "INFO".into(),
                        source: "xray".into(),
                        message: redact_sensitive_text(&line),
                    });
                }
            });
        }
        if let Some(stderr) = child.stderr.take() {
            let tx = log_tx;
            tokio::spawn(async move {
                let mut lines = BufReader::new(stderr).lines();
                while let Ok(Some(line)) = lines.next_line().await {
                    let _ = tx.send(CoreLogLine {
                        level: "WARN".into(),
                        source: "xray".into(),
                        message: redact_sensitive_text(&line),
                    });
                }
            });
        }

        self.child = Some(child);
        Ok(())
    }

    async fn stop(&mut self) -> AppResult<()> {
        if let Some(mut child) = self.child.take() {
            let _ = child.kill().await;
            let _ = child.wait().await;
        }
        Ok(())
    }

    fn is_running(&mut self) -> bool {
        if let Some(child) = self.child.as_mut() {
            matches!(child.try_wait(), Ok(None))
        } else {
            false
        }
    }
}
