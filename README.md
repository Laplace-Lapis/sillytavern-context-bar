# Context Usage Bar

Adds a thin bar at the top of the screen that shows the current input context usage. The bar is colored based on the percentage of context used, changing color according to theme info/warning/error popups colors:
- 0% - 60%: info color (`--info-color`)
- 60% - 90%: warning color (`--warning-color`)
- 90% - 100%: error color (`--error-color`)
Bar also has a tooltip that shows the exact context usage in `current tokens/max input tokens` format. Max tokens are calculated as configured max context size minus the configured response size.

## When context usage is calculated

Context usage is calculated on message generation, using tokenizer for the current API connection.
Once generated context usage for given chat is persisted in chat metadata under `extension-context-usage-bar` key, so it is preserved across chat switches and page reloads.
As there is no (AFAIK) event emitted on changing max context size, the bar would not be updated after such change until next message generation or closing and re-opening the chat.
For chat completions update happens on `CHAT_COMPLETION_PROMPT_READY` event.
For text completions update happens on `GENERATE_AFTER_COMBINE_PROMPTS` event.
For either update also happens on `CHAT_CHANGED`, `CHAT_DELETED` and `GROUP_CHAT_DELETED` events with attempt to load context usage from metadata.

## Extension compatibility.

`Context Usage Bar` extension was tested with [`Chat Top Info Bar`](`https://github.com/SillyTavern/Extension-TopInfoBar`) extension both on its own and under [Rivelle Moonlit Echoes Theme](https://github.com/RivelleDays/SillyTavern-MoonlitEchoesTheme) styling. 
Other UI extensions adding elements to the top of the `sheld` can potentially cause visual issues, but there should be no functional conflicts with other extensions.

## Security guarantees

This extension should only add a UI element to display information about the current context usage. No calls should be done to any external APIs, and no modifications should be done to the outgoing or incoming messages.

## How to install

Use this URL with the extension installer: `https://github.com/Laplace-Lapis/sillytavern-context-bar`

## License

AGPLv3

## Changelog

### 1.1.0
- Internal cleanup pass to unify all my extensions' code style.
