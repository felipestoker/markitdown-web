import { PREVIEW_BLOCKED_TAGS } from './constants.js';
import { countLines, countWords, fmtBytes, fmtColor, fmtLabel } from './utils.js';

function getIconMarkup(ext, color) {
    if (ext === 'youtube') {
        return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><rect x="2" y="4" width="20" height="16" rx="4" fill="rgba(239,68,68,.15)" stroke="${color}" stroke-width="1.5"/><polygon points="10,8.5 16,12 10,15.5" fill="${color}"/></svg>`;
    }

    if (['mp3', 'wav', 'ogg', 'm4a', 'flac', 'aac'].includes(ext)) {
        return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`;
    }

    return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/></svg>`;
}

function sanitizePreviewHtml(html) {
    const documentNode = new DOMParser().parseFromString(html, 'text/html');
    documentNode.querySelectorAll(PREVIEW_BLOCKED_TAGS.join(',')).forEach((element) => element.remove());

    for (const element of documentNode.body.querySelectorAll('*')) {
        for (const attribute of Array.from(element.attributes)) {
            const name = attribute.name.toLowerCase();
            const value = attribute.value.trim();

            if (name.startsWith('on') || name === 'srcdoc' || name === 'style') {
                element.removeAttribute(attribute.name);
                continue;
            }

            if (['href', 'src', 'xlink:href'].includes(name) && /^\s*javascript:/i.test(value)) {
                element.removeAttribute(attribute.name);
                continue;
            }
        }

        if (element.getAttribute('target') === '_blank') {
            element.setAttribute('rel', 'noopener noreferrer');
        }
    }

    return documentNode.body.innerHTML;
}

function renderPreview(elements, markdown) {
    const marked = window.marked;
    if (!marked?.parse) {
        elements.markdownPreview.textContent = markdown;
        return;
    }

    const rawHtml = marked.parse(markdown);
    elements.markdownPreview.innerHTML = sanitizePreviewHtml(rawHtml);

    if (window.hljs) {
        elements.markdownPreview.querySelectorAll('pre code').forEach((block) => {
            try {
                window.hljs.highlightElement(block);
            } catch {
                // Highlighting is best effort only.
            }
        });
    }
}

export function collectElements() {
    return {
        toastContainer: document.getElementById('toastContainer'),
        progressSection: document.getElementById('progressSection'),
        progressLabel: document.getElementById('progressLabel'),
        progressPercent: document.getElementById('progressPercent'),
        progressFill: document.getElementById('progressFill'),
        progressDot: document.getElementById('progressDot'),
        uploadZone: document.getElementById('uploadZone'),
        fileInput: document.getElementById('fileInput'),
        resultSection: document.getElementById('resultSection'),
        fileIcon: document.getElementById('fileIcon'),
        fileName: document.getElementById('fileName'),
        fileMeta: document.getElementById('fileMeta'),
        markdownOutput: document.getElementById('markdownOutput'),
        markdownPreview: document.getElementById('markdownPreview'),
        tabSource: document.getElementById('tabSource'),
        tabPreview: document.getElementById('tabPreview'),
        tabButtons: Array.from(document.querySelectorAll('.tab-btn')),
        historySection: document.getElementById('historySection'),
        historyGrid: document.getElementById('historyGrid'),
        btnCopy: document.getElementById('btnCopy'),
        btnDownload: document.getElementById('btnDownload'),
        btnClearHistory: document.getElementById('btnClearHistory'),
        btnYtTranscribe: document.getElementById('btnYtTranscribe'),
        ytUrl: document.getElementById('ytUrl'),
        ytLang: document.getElementById('ytLang'),
    };
}

export function showToast(elements, message, type = 'success') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;

    const icons = {
        success: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>',
        error: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--danger)" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
        warn: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--warn)" stroke-width="2.5"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
        info: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#3b82f6" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>',
    };

    toast.innerHTML = `${icons[type] || icons.success}<span>${message}</span>`;
    elements.toastContainer.appendChild(toast);

    window.setTimeout(() => {
        toast.classList.add('out');
        window.setTimeout(() => toast.remove(), 300);
    }, 4000);
}

export function showProgress(elements, label, isYouTube = false) {
    elements.progressSection.classList.remove('hidden');
    elements.progressLabel.textContent = label || 'Convertendo...';
    elements.progressPercent.textContent = '0%';
    elements.progressFill.style.width = '0%';
    elements.progressFill.classList.toggle('yt-fill', isYouTube);
    elements.progressDot.classList.toggle('yt', isYouTube);
    elements.progressPercent.style.color = isYouTube ? 'var(--yt)' : 'var(--accent)';
}

export function updateProgress(elements, percentage, label) {
    const value = Math.min(100, Math.max(0, Math.round(percentage)));
    elements.progressPercent.textContent = `${value}%`;
    elements.progressFill.style.width = `${value}%`;
    if (label !== undefined) {
        elements.progressLabel.textContent = label || 'Convertendo...';
    }
}

export function hideProgress(elements) {
    elements.progressSection.classList.add('hidden');
}

export function switchTab(elements, tabName) {
    elements.tabButtons.forEach((button) => {
        const active = button.dataset.tab === tabName;
        button.classList.toggle('active', active);
        button.setAttribute('aria-selected', String(active));
    });

    elements.tabSource.classList.toggle('hidden', tabName !== 'source');
    elements.tabPreview.classList.toggle('hidden', tabName !== 'preview');
}

export function setYouTubeUrlState(elements, isValid) {
    elements.ytUrl.style.borderColor = isValid ? 'var(--yt)' : '';
}

export function renderResult(elements, { filename, size, ext, markdown, elapsed }, options = {}) {
    elements.resultSection.classList.remove('hidden');
    elements.resultSection.classList.remove('fade-up');
    void elements.resultSection.offsetWidth;
    elements.resultSection.classList.add('fade-up');

    elements.uploadZone.classList.remove('upload-full');
    elements.uploadZone.classList.add('upload-compact');

    elements.fileName.textContent = filename;

    const label = fmtLabel(ext);
    const words = countWords(markdown);
    const lines = countLines(markdown);
    let meta = '';
    if (size > 0) meta += `${fmtBytes(size)} — `;
    meta += `${label} — ${words.toLocaleString('pt-BR')} palavras — ${lines.toLocaleString('pt-BR')} linhas — ${elapsed}s`;
    elements.fileMeta.textContent = meta;

    const colors = fmtColor(ext);
    elements.fileIcon.style.background = colors.bg;
    elements.fileIcon.innerHTML = getIconMarkup(ext, colors.fg);

    elements.markdownOutput.textContent = markdown;
    renderPreview(elements, markdown);
    switchTab(elements, options.activeTab || 'source');

    if (options.scroll !== false) {
        elements.resultSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
}

export function renderHistory(elements, history, onSelectItem) {
    if (history.length <= 1) {
        elements.historySection.classList.add('hidden');
        elements.historyGrid.innerHTML = '';
        return;
    }

    elements.historySection.classList.remove('hidden');
    elements.historyGrid.innerHTML = '';

    for (const item of history.slice(1)) {
        const colors = fmtColor(item.ext);
        const card = document.createElement('div');
        card.className = 'history-card';
        card.setAttribute('role', 'button');
        card.setAttribute('tabindex', '0');

        const iconMarkup = item.ext === 'youtube'
            ? `<svg width="12" height="12" viewBox="0 0 24 24" fill="none"><polygon points="10,8 16,12 10,16" fill="${colors.fg}"/></svg>`
            : '';

        card.innerHTML = `
            <div class="flex items-center justify-between mb-2">
                <span class="format-badge" style="background:${colors.bg};color:${colors.fg}">${iconMarkup} ${fmtLabel(item.ext)}</span>
                <span class="text-xs" style="color:var(--muted)">${item.timestamp}</span>
            </div>
            <p class="text-sm font-medium truncate mb-1" style="color:var(--fg)">${item.filename}</p>
            <p class="text-xs" style="color:var(--muted)">${item.size ? `${fmtBytes(item.size)} — ` : ''}${item.words.toLocaleString('pt-BR')} palavras — ${item.time}s</p>
        `;

        card.addEventListener('click', () => onSelectItem(item));
        card.addEventListener('keydown', (event) => {
            if (event.key === 'Enter') onSelectItem(item);
        });

        elements.historyGrid.appendChild(card);
    }
}
