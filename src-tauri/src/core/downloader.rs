use crate::error::{AppError, AppResult};
use crate::models::{CoreBinaryStatus, CoreType};
use crate::security::{sha256_bytes, sha256_file};
use serde::Deserialize;
use std::io::Cursor;
use std::path::{Path, PathBuf};

#[derive(Deserialize)]
struct GithubRelease {
    tag_name: String,
    assets: Vec<GithubAsset>,
}

#[derive(Deserialize)]
struct GithubAsset {
    name: String,
    browser_download_url: String,
}

fn repo_for_core(core: CoreType) -> &'static str {
    match core {
        CoreType::SingBox => "SagerNet/sing-box",
        CoreType::Mihomo => "MetaCubeX/mihomo",
        CoreType::Xray => "XTLS/Xray-core",
    }
}

fn binary_filename(core: CoreType) -> &'static str {
    match core {
        CoreType::SingBox => {
            #[cfg(target_os = "windows")]
            { "sing-box.exe" }
            #[cfg(not(target_os = "windows"))]
            { "sing-box" }
        }
        CoreType::Mihomo => {
            #[cfg(target_os = "windows")]
            { "mihomo.exe" }
            #[cfg(not(target_os = "windows"))]
            { "mihomo" }
        }
        CoreType::Xray => {
            #[cfg(target_os = "windows")]
            { "xray.exe" }
            #[cfg(not(target_os = "windows"))]
            { "xray" }
        }
    }
}

pub fn binary_target_path(bin_dir: &Path, core: CoreType) -> PathBuf {
    bin_dir.join(core.as_str()).join(binary_filename(core))
}

pub fn inspect_core_statuses(bin_dir: &Path) -> Vec<CoreBinaryStatus> {
    [CoreType::SingBox, CoreType::Mihomo, CoreType::Xray]
        .into_iter()
        .map(|core| {
            let path = binary_target_path(bin_dir, core);
            let meta_path = path.with_extension("sha256");
            let installed = path.exists();
            let (version, sha256_verified) = if installed && meta_path.exists() {
                let raw = std::fs::read_to_string(&meta_path).unwrap_or_default();
                let mut parts = raw.split_whitespace();
                let saved_hash = parts.next().unwrap_or_default();
                let saved_ver = parts.next().map(str::to_string);
                let current_hash = sha256_file(&path).unwrap_or_default();
                (
                    saved_ver,
                    !saved_hash.is_empty() && saved_hash.eq_ignore_ascii_case(&current_hash),
                )
            } else {
                (None, false)
            };

            CoreBinaryStatus {
                core,
                installed,
                version,
                sha256_verified,
                path_hint: format!("cores/{}/{}", core.as_str(), binary_filename(core)),
            }
        })
        .collect()
}

fn match_asset_name(core: CoreType, name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    let os = std::env::consts::OS;
    let arch = std::env::consts::ARCH;

    match core {
        CoreType::SingBox => {
            let os_tok = match os {
                "macos" => "darwin",
                "windows" => "windows",
                _ => "linux",
            };
            let arch_tok = match arch {
                "aarch64" => "arm64",
                _ => "amd64",
            };
            lower.contains(os_tok)
                && lower.contains(arch_tok)
                && (lower.ends_with(".tar.gz") || lower.ends_with(".zip"))
                && !lower.contains("legacy")
        }
        CoreType::Mihomo => {
            let os_tok = match os {
                "macos" => "darwin",
                "windows" => "windows",
                _ => "linux",
            };
            let arch_tok = match arch {
                "aarch64" => "arm64",
                _ => "amd64-compatible",
            };
            lower.starts_with("mihomo-")
                && lower.contains(os_tok)
                && lower.contains(arch_tok)
                && (lower.ends_with(".gz") || lower.ends_with(".zip"))
        }
        CoreType::Xray => {
            let os_tok = match os {
                "macos" => "macos",
                "windows" => "windows",
                _ => "linux",
            };
            let arch_tok = match arch {
                "aarch64" => "arm64-v8a",
                _ => "64",
            };
            lower.contains(os_tok) && lower.contains(arch_tok) && lower.ends_with(".zip")
        }
    }
}

pub async fn download_and_verify_core(
    bin_dir: &Path,
    core: CoreType,
) -> AppResult<CoreBinaryStatus> {
    let client = reqwest::Client::builder()
        .user_agent("XCore/1.0")
        .timeout(std::time::Duration::from_secs(120))
        .build()?;

    let api_url = format!(
        "https://api.github.com/repos/{}/releases/latest",
        repo_for_core(core)
    );
    let release: GithubRelease = client.get(&api_url).send().await?.json().await?;

    let asset = release
        .assets
        .iter()
        .find(|a| match_asset_name(core, &a.name))
        .ok_or_else(|| {
            AppError::Core(format!("未找到适配当前系统架构的 {:?} 发布包", core))
        })?;

    // Fail-closed: require an official checksum asset before installing any core binary.
    let expected_dgst = format!("{}.dgst", asset.name.to_ascii_lowercase());
    let checksum_asset = release
        .assets
        .iter()
        .find(|a| a.name.to_ascii_lowercase() == expected_dgst)
        .or_else(|| {
            release.assets.iter().find(|a| {
                let lower = a.name.to_ascii_lowercase();
                lower.contains("checksum") || lower.contains("sha256")
            })
        })
        .ok_or_else(|| {
            AppError::Security(format!(
                "未找到 {:?} 官方 SHA256 校验文件，已拒绝安装未校验内核",
                core
            ))
        })?;

    let cs_text = client
        .get(&checksum_asset.browser_download_url)
        .send()
        .await?
        .text()
        .await?;

    let archive_bytes = client
        .get(&asset.browser_download_url)
        .send()
        .await?
        .bytes()
        .await?;

    let archive_hash = sha256_bytes(&archive_bytes);
    if !cs_text.to_ascii_lowercase().contains(&archive_hash) {
        return Err(AppError::Security(format!(
            "{:?} 发布包 SHA256 校验失败，已中止安装",
            core
        )));
    }

    let target_path = binary_target_path(bin_dir, core);
    if let Some(parent) = target_path.parent() {
        std::fs::create_dir_all(parent)?;
    }

    extract_binary(
        &asset.name,
        &archive_bytes,
        &target_path,
        binary_filename(core),
    )?;

    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        std::fs::set_permissions(&target_path, std::fs::Permissions::from_mode(0o755))?;
    }

    let final_bin_hash = sha256_file(&target_path)?;
    std::fs::write(
        target_path.with_extension("sha256"),
        format!("{} {}", final_bin_hash, release.tag_name),
    )?;

    Ok(CoreBinaryStatus {
        core,
        installed: true,
        version: Some(release.tag_name),
        sha256_verified: true,
        path_hint: format!("cores/{}/{}", core.as_str(), binary_filename(core)),
    })
}

fn extract_binary(
    asset_name: &str,
    bytes: &[u8],
    target_path: &Path,
    expected_bin: &str,
) -> AppResult<()> {
    let lower = asset_name.to_ascii_lowercase();
    if lower.ends_with(".zip") {
        let mut archive = zip::ZipArchive::new(Cursor::new(bytes))
            .map_err(|e| AppError::Core(format!("解压 ZIP 失败: {}", e)))?;
        for i in 0..archive.len() {
            let mut file = archive
                .by_index(i)
                .map_err(|e| AppError::Core(format!("读取 ZIP 条目失败: {}", e)))?;
            let fname = Path::new(file.name())
                .file_name()
                .and_then(|s| s.to_str())
                .unwrap_or_default();
            if fname.eq_ignore_ascii_case(expected_bin) {
                let mut out = std::fs::File::create(target_path)?;
                std::io::copy(&mut file, &mut out)?;
                return Ok(());
            }
        }
        return Err(AppError::Core(format!(
            "压缩包中未找到目标可执行文件 {}",
            expected_bin
        )));
    } else if lower.ends_with(".tar.gz") {
        let gz = flate2::read::GzDecoder::new(Cursor::new(bytes));
        let mut tar = tar::Archive::new(gz);
        for entry in tar.entries()? {
            let mut entry = entry?;
            let path = entry.path()?;
            let fname = path
                .file_name()
                .and_then(|s| s.to_str())
                .unwrap_or_default();
            if fname.eq_ignore_ascii_case(expected_bin) {
                let mut out = std::fs::File::create(target_path)?;
                std::io::copy(&mut entry, &mut out)?;
                return Ok(());
            }
        }
        return Err(AppError::Core(format!(
            "tar.gz 中未找到目标可执行文件 {}",
            expected_bin
        )));
    } else if lower.ends_with(".gz") {
        let mut gz = flate2::read::GzDecoder::new(Cursor::new(bytes));
        let mut out = std::fs::File::create(target_path)?;
        std::io::copy(&mut gz, &mut out)?;
        return Ok(());
    }

    Err(AppError::Core(format!("不支持的归档格式: {}", asset_name)))
}

pub async fn download_binary_rulesets(ruleset_dir: &Path) -> AppResult<Vec<String>> {
    std::fs::create_dir_all(ruleset_dir)?;
    let client = reqwest::Client::builder()
        .user_agent("XCore/1.0")
        .timeout(std::time::Duration::from_secs(60))
        .build()?;

    let sources = [
        (
            "geosite-cn.srs",
            "https://raw.githubusercontent.com/SagerNet/sing-geosite/rule-set/geosite-cn.srs",
        ),
        (
            "geoip-cn.srs",
            "https://raw.githubusercontent.com/SagerNet/sing-geoip/rule-set/geoip-cn.srs",
        ),
    ];

    let mut downloaded = Vec::new();
    for (filename, url) in sources {
        let bytes = client.get(url).send().await?.bytes().await?;
        let target = ruleset_dir.join(filename);
        std::fs::write(&target, &bytes)?;
        downloaded.push(filename.to_string());
    }
    Ok(downloaded)
}
