use serde_json::Value;
use tauri::State;
use crate::commands::discord::get_token;
use crate::http_client::discord_client;
use crate::rate_limit::{limits, rate_limited_get, RateLimiter};

fn validate_id(id: &str) -> Result<(), String> {
    if id.is_empty() || id.len() > 20 || !id.bytes().all(|value| value.is_ascii_digit()) {
        return Err("Identificador de sticker inválido.".into());
    }
    Ok(())
}

pub(crate) fn validate_sticker_ids(ids: &[String]) -> Result<(), String> {
    if ids.len() > 3 { return Err("Envie até 3 stickers por mensagem.".into()); }
    for (index, id) in ids.iter().enumerate() {
        validate_id(id)?;
        if ids[..index].contains(id) { return Err("Sticker repetido na mensagem.".into()); }
    }
    Ok(())
}

#[tauri::command]
pub async fn get_guild_stickers(account_id: String, guild_id: String, rl: State<'_, RateLimiter>, app: tauri::AppHandle) -> Result<Vec<Value>, String> {
    validate_id(&guild_id)?;
    let token = get_token(&account_id, &app)?;
    let client = discord_client(&token)?;
    let (limit, window) = limits::GENERAL_GET;
    rate_limited_get(&client, &rl, &format!("https://discord.com/api/v10/guilds/{guild_id}/stickers"), &format!("stickers:{guild_id}"), limit, window).await
}

#[tauri::command]
pub async fn get_sticker_packs(account_id: String, rl: State<'_, RateLimiter>, app: tauri::AppHandle) -> Result<Value, String> {
    let token = get_token(&account_id, &app)?;
    let client = discord_client(&token)?;
    let (limit, window) = limits::GENERAL_GET;
    rate_limited_get(&client, &rl, "https://discord.com/api/v10/sticker-packs", "sticker-packs", limit, window).await
}

#[tauri::command]
pub async fn get_sticker_animation(sticker_id: String) -> Result<Value, String> {
    validate_id(&sticker_id)?;
    // No account credentials are sent to the CDN. A fixed host also prevents arbitrary URL fetches.
    let client = reqwest::Client::builder().timeout(std::time::Duration::from_secs(15))
        .redirect(reqwest::redirect::Policy::none()).build().map_err(|e| e.to_string())?;
    let mut response = client.get(format!("https://cdn.discordapp.com/stickers/{sticker_id}.json"))
        .send().await.map_err(|_| "Não foi possível carregar o sticker.".to_string())?
        .error_for_status().map_err(|_| "Sticker indisponível.".to_string())?;
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|_| "Falha ao carregar o sticker.".to_string())? {
        if bytes.len() + chunk.len() > 2 * 1024 * 1024 { return Err("Sticker excede o tamanho permitido.".into()); }
        bytes.extend_from_slice(&chunk);
    }
    let animation: Value = serde_json::from_slice(&bytes).map_err(|_| "Sticker inválido.".to_string())?;
    if !animation["layers"].is_array() { return Err("Animação de sticker inválida.".into()); }
    Ok(animation)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn validates_message_stickers() {
        assert!(validate_sticker_ids(&[]).is_ok());
        assert!(validate_sticker_ids(&["123".into(), "456".into()]).is_ok());
        assert!(validate_sticker_ids(&vec!["123".into(); 4]).is_err());
        assert!(validate_sticker_ids(&["123".into(), "123".into()]).is_err());
        for invalid in ["", "../file", "123?token=x", "123456789012345678901"] {
            assert!(validate_sticker_ids(&[invalid.into()]).is_err());
        }
    }

    #[test]
    fn preserves_rich_history_and_referenced_stickers() {
        let author = serde_json::json!({ "id": "1", "username": "test", "discriminator": "0", "avatar": null });
        let sticker = serde_json::json!({ "id": "123", "name": "Wave", "format_type": 3 });
        let reply = serde_json::json!({ "id": "2", "content": "", "author": author, "timestamp": "2026-10-21T00:00:00Z", "attachments": [], "embeds": [], "sticker_items": [sticker] });
        let original = serde_json::json!({ "id": "3", "content": "", "author": author, "timestamp": "2026-10-21T00:00:00Z", "attachments": [], "embeds": [], "flags": 32768, "application_id": "456", "components": [{ "type": 17, "components": [{ "type": 10, "content": "Nested" }] }], "referenced_message": reply });
        let parsed: crate::commands::discord::DiscordMessage = serde_json::from_value(original).unwrap();
        let serialized = serde_json::to_value(parsed).unwrap();
        assert_eq!(serialized["flags"], 32768);
        assert_eq!(serialized["application_id"], "456");
        assert_eq!(serialized["components"][0]["components"][0]["content"], "Nested");
        assert_eq!(serialized["referenced_message"]["sticker_items"][0]["format_type"], 3);
    }
}
