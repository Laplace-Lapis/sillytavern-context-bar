// getMaxPromptTokens has no SillyTavern.getContext() equivalent
import { getMaxPromptTokens } from '../../../../script.js';

// No extension_settings — this extension has nothing to configure, only per-chat metadata.
const METADATA_KEY = 'extension-context-usage-bar';
const EXT_PATH = 'third-party/sillytavern-context-bar';

const BAR_ID = 'contextUsageBar';
const FILL_ID = 'contextUsageBarFill';
const WARN_THRESHOLD = 0.6;
const CRITICAL_THRESHOLD = 0.9;

// Set to true when the main Generate() fires, cleared after the first
// GENERATE_AFTER_COMBINE_PROMPTS we process, so we ignore internal
// raw generates triggered by extensions (e.g. memory summarization).
let isMainGeneration = false;

function patchSheldIfNeeded() {
    const sheld = document.getElementById('sheld');
    if (!sheld) return;
    if (getComputedStyle(sheld).display === 'grid') {
        sheld.classList.add('flexPatch');
    }
}

async function createBar() {
    const chat = document.getElementById('chat');
    if (!chat || document.getElementById(BAR_ID)) return;

    const { renderExtensionTemplateAsync } = SillyTavern.getContext();
    const html = await renderExtensionTemplateAsync(EXT_PATH, 'bar');
    chat.insertAdjacentHTML('beforebegin', html);
}

function updateBar(tokens, max) {
    const bar = document.getElementById(BAR_ID);
    const fill = document.getElementById(FILL_ID);
    if (!bar || !fill) return;

    const { t } = SillyTavern.getContext();
    const pct = max > 0 ? Math.min(tokens / max, 1) : 0;

    fill.style.width = `${(pct * 100).toFixed(2)}%`;
    fill.classList.remove('context-bar-fill--warn', 'context-bar-fill--critical');

    if (pct >= CRITICAL_THRESHOLD) {
        fill.classList.add('context-bar-fill--critical');
    } else if (pct >= WARN_THRESHOLD) {
        fill.classList.add('context-bar-fill--warn');
    }

    bar.title = max > 0 ? t`${tokens.toLocaleString()} / ${max.toLocaleString()} tokens` : '';
}

async function onCombinedPrompt({ prompt, dryRun }) {
    if (!isMainGeneration || dryRun) return;

    // For text-completion APIs the prompt is a string.
    // For OAI, GENERATE_AFTER_COMBINE_PROMPTS may fire with an empty/null value
    // because the actual messages are assembled later via prepareOpenAIMessages.
    // In that case we leave isMainGeneration = true so the CHAT_COMPLETION_PROMPT_READY
    // handler can pick it up.
    if (typeof prompt !== 'string' || !prompt) return;
    isMainGeneration = false;

    const max = getMaxPromptTokens();
    if (!max) return;

    const { getTokenCountAsync } = SillyTavern.getContext();
    const tokens = await getTokenCountAsync(prompt);
    updateBar(tokens, max);
    persistBarState(tokens, max);
}

async function onChatCompletionPrompt({ chat }) {
    if (!isMainGeneration) return;
    isMainGeneration = false;

    if (!Array.isArray(chat) || !chat.length) return;

    const max = getMaxPromptTokens();
    if (!max) return;

    const text = chat.map(m => {
        if (typeof m.content === 'string') return m.content;
        if (Array.isArray(m.content)) return m.content.map(c => c.text ?? '').join('');
        return '';
    }).join('\n');

    if (!text) return;

    const { getTokenCountAsync } = SillyTavern.getContext();
    const tokens = await getTokenCountAsync(text);
    updateBar(tokens, max);
    persistBarState(tokens, max);
}

function persistBarState(tokens, max) {
    const { chatMetadata, saveMetadataDebounced } = SillyTavern.getContext();
    chatMetadata[METADATA_KEY] = { tokens, max };
    saveMetadataDebounced();
}

function onChatChanged() {
    const { chatMetadata } = SillyTavern.getContext();
    const saved = chatMetadata[METADATA_KEY];
    if (saved?.max) {
        updateBar(saved.tokens, saved.max);
    } else {
        updateBar(0, 0);
    }
}

// --- Fixed-TopBar compatibility (e.g. MoonlitEchoes theme) ---
// When another extension moves #extensionTopBar to position:fixed it leaves
// our bar at the top of the sheld content area, visually overlapping the now-
// floating TopInfoBar. We detect this via computed style and toggle a body
// class that adds enough margin-top to clear it.
function syncFixedTopBarCompat() {
    const topBar = document.getElementById('extensionTopBar');
    const isFixed = topBar ? getComputedStyle(topBar).position === 'fixed' : false;
    document.body.classList.toggle('context-bar-fixed-topbar', isFixed);
}

export async function init() {
    patchSheldIfNeeded();
    await createBar();

    const { eventSource, event_types } = SillyTavern.getContext();

    // GENERATION_STARTED fires for every user-visible generation, including
    // dryRun context estimation passes. The third argument is the dryRun flag.
    eventSource.on(event_types.GENERATION_STARTED, (type, params, isDryRun) => {
        isMainGeneration = !isDryRun;
    });

    eventSource.on(event_types.GENERATE_AFTER_COMBINE_PROMPTS, onCombinedPrompt);
    eventSource.on(event_types.CHAT_COMPLETION_PROMPT_READY, onChatCompletionPrompt);

    for (const ev of [event_types.CHAT_CHANGED, event_types.CHAT_DELETED, event_types.GROUP_CHAT_DELETED]) {
        eventSource.on(ev, onChatChanged);
    }

    // Check on APP_READY (all extensions have loaded and applied their CSS).
    eventSource.on(event_types.APP_READY, syncFixedTopBarCompat);

    // Re-check whenever stylesheets are added/removed from <head> — that is how
    // MoonlitEchoes injects and removes its CSS when the user toggles the theme.
    new MutationObserver(syncFixedTopBarCompat)
        .observe(document.head, { childList: true });
}

jQuery(async () => {
    await init();
});
