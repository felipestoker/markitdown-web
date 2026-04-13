import { FORMAT_COLORS, FORMAT_LABELS } from './constants.js';

export function fmtBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';

    const units = ['B', 'KB', 'MB', 'GB'];
    const index = Math.min(
        Math.floor(Math.log(bytes) / Math.log(1024)),
        units.length - 1,
    );

    return `${parseFloat((bytes / Math.pow(1024, index)).toFixed(1))} ${units[index]}`;
}

export function countWords(text = '') {
    const normalized = text.trim();
    if (!normalized) return 0;
    return normalized.split(/\s+/).filter((word) => word.length > 0).length;
}

export function countLines(text = '') {
    if (!text) return 0;
    return text.split('\n').length;
}

export function getExt(filename = '') {
    const parts = filename.split('.');
    if (parts.length < 2) return '';
    return parts.pop().toLowerCase();
}

export function fmtColor(ext) {
    return FORMAT_COLORS[ext] || { bg: 'rgba(148,163,184,.1)', fg: '#cbd5e1' };
}

export function fmtLabel(ext = '') {
    return FORMAT_LABELS[ext] || ext.toUpperCase() || 'Arquivo';
}

export function fmtDuration(seconds) {
    const safeSeconds = Math.max(0, Number(seconds) || 0);
    const hours = Math.floor(safeSeconds / 3600);
    const minutes = Math.floor((safeSeconds % 3600) / 60);
    const secs = Math.round(safeSeconds % 60);

    if (hours > 0) return `${hours}h ${minutes}m ${secs}s`;
    if (minutes > 0) return `${minutes}m ${secs}s`;
    return `${secs}s`;
}

export function fmtTimestamp(seconds) {
    const safeSeconds = Math.max(0, Number(seconds) || 0);
    const minutes = Math.floor(safeSeconds / 60);
    const secs = Math.floor(safeSeconds % 60);
    return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function sanitizeBaseName(name = 'convertido') {
    const cleaned = name
        .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    return cleaned || 'convertido';
}

export function escapeMarkdownTableCell(value) {
    return String(value).replace(/\|/g, '\\|');
}

export function formatLocaleNumber(value) {
    return Number(value).toLocaleString('pt-BR');
}
