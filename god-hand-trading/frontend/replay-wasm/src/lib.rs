pub mod api;
pub mod app;
pub mod canvas_chart;
pub mod engine;
pub mod types;

use std::cell::RefCell;

use leptos::prelude::*;
use wasm_bindgen::prelude::*;

thread_local! {
    static UNMOUNT_FN: RefCell<Option<Box<dyn FnOnce()>>> = RefCell::new(None);
}

#[wasm_bindgen]
pub fn mount_replay_app(root_id: &str, api_base_url: &str, initial_symbol: &str) -> Result<(), JsValue> {
    console_error_panic_hook::set_once();

    // Clean up any previous mount
    unmount_replay_app();

    let document = web_sys::window()
        .and_then(|w| w.document())
        .ok_or_else(|| JsValue::from_str("Missing window/document"))?;
    let root = document
        .get_element_by_id(root_id)
        .ok_or_else(|| JsValue::from_str(&format!("Mount element #{} not found", root_id)))?;
    let root_el: web_sys::HtmlElement = root
        .dyn_into()
        .map_err(|_| JsValue::from_str("Mount element is not an HtmlElement"))?;

    let base = api_base_url.to_string();
    let sym = initial_symbol.to_string();
    let handle = mount_to(root_el, move || {
        view! { <app::ReplayApp api_base_url=base initial_symbol=sym /> }
    });

    UNMOUNT_FN.with(|slot| {
        *slot.borrow_mut() = Some(Box::new(move || drop(handle)));
    });
    Ok(())
}

#[wasm_bindgen]
pub fn unmount_replay_app() {
    UNMOUNT_FN.with(|slot| {
        if let Some(unmount) = slot.borrow_mut().take() {
            unmount();
        }
    });
}
