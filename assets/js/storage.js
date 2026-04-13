import { MAX_HISTORY_ITEMS, STORAGE_KEY } from './constants.js';
import { countLines, countWords } from './utils.js';

function normalizeHistoryItem(item) {
    if (!item || typeof item !== 'object') return null;

    const markdown = typeof item.markdown === 'string' ? item.markdown : '';
    const filename = typeof item.filename === 'string' && item.filename.trim()
        ? item.filename
        : 'convertido';

    const normalized = {
        id: item.id ?? Date.now(),
        filename,
        size: Number.isFinite(item.size) ? item.size : 0,
        ext: typeof item.ext === 'string' ? item.ext : '',
        markdown,
        words: Number.isFinite(item.words) ? item.words : countWords(markdown),
        lines: Number.isFinite(item.lines) ? item.lines : countLines(markdown),
        time: typeof item.time === 'string' || typeof item.time === 'number'
            ? String(item.time)
            : '0.0',
        timestamp: typeof item.timestamp === 'string'
            ? item.timestamp
            : new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
    };

    if (typeof item.ytUrl === 'string' && item.ytUrl.trim()) {
        normalized.ytUrl = item.ytUrl;
    }

    return normalized;
}

export function replaceHistory(history) {
    const normalized = Array.isArray(history)
        ? history
            .map(normalizeHistoryItem)
            .filter(Boolean)
            .slice(0, MAX_HISTORY_ITEMS)
        : [];

    try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    } catch (error) {
        console.warn('Nao foi possivel salvar o historico local.', error);
    }

    return normalized;
}

export function prependHistoryItem(history, item) {
    return replaceHistory([item, ...(Array.isArray(history) ? history : [])]);
}

export function loadHistory() {
    try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (!raw) return [];

        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];

        return parsed
            .map(normalizeHistoryItem)
            .filter(Boolean)
            .slice(0, MAX_HISTORY_ITEMS);
    } catch (error) {
        console.warn('Nao foi possivel carregar o historico local.', error);
        return [];
    }
}
