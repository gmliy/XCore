use crate::error::{AppError, AppResult};

const BYPASS_DOMAINS: &str =
    "localhost,127.0.0.1,::1,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,169.254.0.0/16,<local>";

pub fn enable_system_proxy(port: u16) -> AppResult<()> {
    #[cfg(any(target_os = "macos", target_os = "windows", target_os = "linux"))]
    {
        let proxy = sysproxy::Sysproxy {
            enable: true,
            host: "127.0.0.1".to_string(),
            port,
            bypass: BYPASS_DOMAINS.to_string(),
        };
        proxy
            .set_system_proxy()
            .map_err(|e| AppError::SysProxy(format!("启用系统代理失败: {}", e)))?;
        Ok(())
    }

    #[cfg(not(any(target_os = "macos", target_os = "windows", target_os = "linux")))]
    {
        let _ = port;
        Ok(())
    }
}

pub fn disable_system_proxy() -> AppResult<()> {
    #[cfg(any(target_os = "macos", target_os = "windows", target_os = "linux"))]
    {
        let proxy = sysproxy::Sysproxy {
            enable: false,
            host: "127.0.0.1".to_string(),
            port: 0,
            bypass: BYPASS_DOMAINS.to_string(),
        };
        proxy
            .set_system_proxy()
            .map_err(|e| AppError::SysProxy(format!("关闭系统代理失败: {}", e)))?;
        Ok(())
    }

    #[cfg(not(any(target_os = "macos", target_os = "windows", target_os = "linux")))]
    {
        Ok(())
    }
}
