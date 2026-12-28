const KEYRING_SERVICE: &str = "ai.kora.desktop";

fn validate_provider_id(provider_id: &str) -> Result<&'static str, String> {
    match provider_id {
        "gemini" => Ok("api-key-gemini"),
        "openai-compatible" => Ok("api-key-openai-compatible"),
        _ => Err("Unsupported credential slot.".to_string()),
    }
}

#[tauri::command]
fn health_check() -> &'static str {
    "KORA native core is online"
}

#[cfg(target_os = "windows")]
#[tauri::command]
fn set_api_key(provider_id: String, secret: String) -> Result<(), String> {
    let account = validate_provider_id(&provider_id)?;
    let entry = keyring::Entry::new(KEYRING_SERVICE, account)
        .map_err(|_| "Could not access Windows Credential Manager.".to_string())?;
    let trimmed = secret.trim();
    if trimmed.is_empty() {
        match entry.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => return Ok(()),
            Err(_) => return Err("Could not remove credential from Windows Credential Manager.".to_string()),
        }
    }
    entry
        .set_password(trimmed)
        .map_err(|_| "Could not store credential in Windows Credential Manager.".to_string())
}

#[cfg(not(target_os = "windows"))]
#[tauri::command]
fn set_api_key(provider_id: String, _secret: String) -> Result<(), String> {
    let _ = validate_provider_id(&provider_id)?;
    Err("Persistent OS credential storage is currently configured for Windows only.".to_string())
}

#[cfg(target_os = "windows")]
#[tauri::command]
fn get_api_key(provider_id: String) -> Result<Option<String>, String> {
    let account = validate_provider_id(&provider_id)?;
    let entry = keyring::Entry::new(KEYRING_SERVICE, account)
        .map_err(|_| "Could not access Windows Credential Manager.".to_string())?;
    match entry.get_password() {
        Ok(value) => {
            if value.trim().is_empty() {
                Ok(None)
            } else {
                Ok(Some(value))
            }
        }
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(_) => Err("Could not read credential from Windows Credential Manager.".to_string()),
    }
}

#[cfg(not(target_os = "windows"))]
#[tauri::command]
fn get_api_key(provider_id: String) -> Result<Option<String>, String> {
    let _ = validate_provider_id(&provider_id)?;
    Ok(None)
}

#[cfg(target_os = "windows")]
#[tauri::command]
fn delete_api_key(provider_id: String) -> Result<(), String> {
    let account = validate_provider_id(&provider_id)?;
    let entry = keyring::Entry::new(KEYRING_SERVICE, account)
        .map_err(|_| "Could not access Windows Credential Manager.".to_string())?;
    match entry.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(_) => Err("Could not remove credential from Windows Credential Manager.".to_string()),
    }
}

#[cfg(not(target_os = "windows"))]
#[tauri::command]
fn delete_api_key(provider_id: String) -> Result<(), String> {
    let _ = validate_provider_id(&provider_id)?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            health_check,
            set_api_key,
            get_api_key,
            delete_api_key
        ])
        .run(tauri::generate_context!())
        .expect("error while running KORA AI");
}

#[cfg(test)]
mod tests {
    use super::validate_provider_id;

    #[test]
    fn allows_only_known_provider_slots() {
        assert_eq!(validate_provider_id("gemini").unwrap(), "api-key-gemini");
        assert_eq!(
            validate_provider_id("openai-compatible").unwrap(),
            "api-key-openai-compatible"
        );
        assert!(validate_provider_id("ollama").is_err());
        assert!(validate_provider_id("../arbitrary").is_err());
        assert!(validate_provider_id("").is_err());
    }
}
