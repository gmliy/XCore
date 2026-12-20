#[cfg(any(target_os = "macos", target_os = "windows"))]
use crate::error::AppError;
use crate::error::AppResult;
use crate::models::PrivilegeStatus;
use std::path::Path;

pub fn check_privilege_status() -> PrivilegeStatus {
    #[cfg(target_os = "macos")]
    {
        let plist = Path::new("/Library/LaunchDaemons/com.xcore.tun.plist");
        let installed = plist.exists();
        let running = if installed {
            std::process::Command::new("launchctl")
                .args(["print", "system/com.xcore.tun"])
                .output()
                .map(|o| o.status.success())
                .unwrap_or(false)
        } else {
            false
        };
        PrivilegeStatus {
            platform: "macos".into(),
            tun_service_installed: installed,
            tun_service_running: running,
            mechanism: "macOS LaunchDaemon".into(),
        }
    }

    #[cfg(target_os = "windows")]
    {
        let output = std::process::Command::new("sc")
            .args(["query", "XCoreTunService"])
            .output();
        let (installed, running) = match output {
            Ok(out) if out.status.success() => {
                let text = String::from_utf8_lossy(&out.stdout);
                (true, text.contains("RUNNING"))
            }
            _ => (false, false),
        };
        PrivilegeStatus {
            platform: "windows".into(),
            tun_service_installed: installed,
            tun_service_running: running,
            mechanism: "Windows Service".into(),
        }
    }

    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        PrivilegeStatus {
            platform: std::env::consts::OS.into(),
            tun_service_installed: false,
            tun_service_running: false,
            mechanism: "System VPN / CAP_NET_ADMIN".into(),
        }
    }
}

pub fn install_tun_service(app_data_dir: &Path) -> AppResult<PrivilegeStatus> {
    #[cfg(target_os = "macos")]
    {
        let singbox_bin = app_data_dir.join("cores").join("singbox").join("sing-box");
        let config_path = app_data_dir
            .join("configs")
            .join("singbox")
            .join("config.json");
        let plist_content = format!(
            r#"<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>com.xcore.tun</string>
  <key>ProgramArguments</key>
  <array>
    <string>{}</string>
    <string>run</string>
    <string>-c</string>
    <string>{}</string>
  </array>
  <key>RunAtLoad</key>
  <false/>
  <key>KeepAlive</key>
  <false/>
</dict>
</plist>
"#,
            singbox_bin.display(),
            config_path.display()
        );
        let staging = app_data_dir.join("com.xcore.tun.plist");
        std::fs::write(&staging, plist_content)?;

        let script = format!(
            "do shell script \"launchctl bootout system/com.xcore.tun 2>/dev/null || true; cp '{}' /Library/LaunchDaemons/com.xcore.tun.plist && chown root:wheel /Library/LaunchDaemons/com.xcore.tun.plist && chmod 644 /Library/LaunchDaemons/com.xcore.tun.plist && launchctl bootstrap system /Library/LaunchDaemons/com.xcore.tun.plist\" with administrator privileges",
            staging.display()
        );
        let status = std::process::Command::new("osascript")
            .arg("-e")
            .arg(script)
            .status()?;
        if !status.success() {
            return Err(AppError::Core("macOS LaunchDaemon 安装被取消或失败".into()));
        }
        Ok(check_privilege_status())
    }

    #[cfg(target_os = "windows")]
    {
        let singbox_bin = app_data_dir
            .join("cores")
            .join("singbox")
            .join("sing-box.exe");
        let config_path = app_data_dir
            .join("configs")
            .join("singbox")
            .join("config.json");
        let bin_cmd = format!(
            "\\\"{}\\\" run -c \\\"{}\\\"",
            singbox_bin.display(),
            config_path.display()
        );
        let already_exists = std::process::Command::new("sc")
            .args(["query", "XCoreTunService"])
            .output()
            .map(|o| o.status.success())
            .unwrap_or(false);
        let sc_action = if already_exists { "config" } else { "create" };
        let ps_cmd = format!(
            "Start-Process sc.exe -Verb RunAs -Wait -ArgumentList '{}','XCoreTunService','binPath=','{}','start=','demand'",
            sc_action, bin_cmd
        );
        let status = std::process::Command::new("powershell")
            .args(["-NoProfile", "-Command", &ps_cmd])
            .status()?;
        if !status.success() {
            return Err(AppError::Core("Windows Service 安装被取消或失败".into()));
        }
        Ok(check_privilege_status())
    }

    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        let _ = app_data_dir;
        Ok(check_privilege_status())
    }
}
