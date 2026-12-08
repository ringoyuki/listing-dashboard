# Extension source update

OWNER trial source changes only. This directory is not a standalone install package. The existing local extension runtime and its inventory price mapping stay local; no inventory CSV/JSON or API key is included here. API requests run in the existing owner-only Google Apps Script deployment. A/B continue to use the existing comment until staff API access is configured and verified.

## 2026-12-09: toolbar visibility (local runtime 1.0.9)

Click the 出品管理132 toolbar icon to hide/show both floating panels. OFF is stored in chrome.storage.local under ry132_panel_hidden_v1 and shared across tabs. It survives navigation, page reloads, extension updates and browser restarts. Clicking again restores the panels without clearing entered values or work history. The icon shows OFF while hidden.

The manifest reference now loads panel-visibility.js before each panel script. This directory remains a source update, not a standalone install package. Update the existing local extension folder, reload the extension once in chrome://extensions, then reload open product tabs. Do not uninstall/reinstall the extension; existing storage should be retained.

Verified using actual MV3 content scripts and extension storage in isolated Chromium with synthetic marketplace pages, including a full browser restart. Toolbar handling was exercised by invoking its registered listener. User Chrome was not operated.
