use wasm_bindgen::JsCast;
use wasm_bindgen_futures::JsFuture;
use web_sys::{Request, RequestInit, RequestMode, Response};

use crate::types::ReplayData;

pub async fn fetch_replay_data(
    base_url: &str,
    year_from: u32,
    month_from: u32,
    year_to: u32,
    month_to: u32,
    timeframe: &str,
    symbol: &str,
    candles_only: bool,
) -> Result<ReplayData, String> {
    let url = format!(
        "{}/trading/replay?year_from={}&month_from={}&year_to={}&month_to={}&timeframe={}&symbol={}{}",
        base_url.trim_end_matches('/'),
        year_from,
        month_from,
        year_to,
        month_to,
        timeframe,
        js_sys::encode_uri_component(symbol),
        if candles_only { "&candles_only=true" } else { "" }
    );

    let opts = RequestInit::new();
    opts.set_method("GET");
    opts.set_mode(RequestMode::Cors);

    let request = Request::new_with_str_and_init(&url, &opts)
        .map_err(|e| format!("Request build error: {:?}", e))?;

    let window = web_sys::window().ok_or_else(|| "No window object".to_string())?;
    let resp_value = JsFuture::from(window.fetch_with_request(&request))
        .await
        .map_err(|e| format!("Fetch error: {:?}", e))?;

    let resp: Response = resp_value
        .dyn_into()
        .map_err(|_| "Response cast failed".to_string())?;

    if !resp.ok() {
        let status = resp.status();
        let body = JsFuture::from(resp.text().map_err(|e| format!("{:?}", e))?)
            .await
            .ok()
            .and_then(|v| v.as_string())
            .unwrap_or_default();
        return Err(format!("API error {}: {}", status, body));
    }

    let text = JsFuture::from(resp.text().map_err(|e| format!("Text error: {:?}", e))?)
        .await
        .map_err(|e| format!("Read body error: {:?}", e))?
        .as_string()
        .ok_or_else(|| "Empty response body".to_string())?;

    serde_json::from_str::<ReplayData>(&text).map_err(|e| format!("JSON parse error: {}", e))
}
