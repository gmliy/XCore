use serde::Serialize;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum AppError {
    #[error("配置无效: {0}")]
    InvalidConfig(String),
    #[error("节点不存在: {0}")]
    NodeNotFound(String),
    #[error("订阅错误: {0}")]
    Subscription(String),
    #[error("内核操作失败: {0}")]
    Core(String),
    #[error("安全校验失败: {0}")]
    Security(String),
    #[error("系统代理错误: {0}")]
    SysProxy(String),
    #[error("检查更新失败: {0}")]
    Update(String),
    #[error("IO 错误: {0}")]
    Io(#[from] std::io::Error),
    #[error("网络请求错误: {0}")]
    Http(#[from] reqwest::Error),
    #[error("JSON 序列化错误: {0}")]
    Json(#[from] serde_json::Error),
    #[error("YAML 解析错误: {0}")]
    Yaml(#[from] serde_yaml::Error),
}

impl Serialize for AppError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        serializer.serialize_str(&self.to_string())
    }
}

pub type AppResult<T> = Result<T, AppError>;
