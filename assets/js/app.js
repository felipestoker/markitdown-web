import { createInitialState } from './constants.js';
import { convertYouTube, extractYtId, getConverter, setupPdfWorker } from './converters.js';
import { loadHistory, prependHistoryItem, replaceHistory } from './storage.js';
import {
    collectElements,
    hideProgress,
    renderHistory,
    renderResult,
    setYouTubeUrlState,
    showProgress,
    showToast,
    switchTab,
    updateProgress,
} from './ui.js';
import { countLines, countWords, fmtLabel, getExt, sanitizeBaseName } from './utils.js';

setupPdfWorker();

const elements = collectElements();
const state = createInitialState();
state.history = loadHistory();

if (window.marked?.setOptions) {
    window.marked.setOptions({
        gfm: true,
        breaks: false,
    });
}

function createHistoryItem({ filename, size, ext, markdown, elapsed, ytUrl }) {
    const item = {
        id: Date.now(),
        filename,
        size,
        ext,
        markdown,
        words: countWords(markdown),
        lines: countLines(markdown),
        time: String(elapsed),
        timestamp: new Date().toLocaleTimeString('pt-BR', {
            hour: '2-digit',
            minute: '2-digit',
        }),
    };

    if (ytUrl) item.ytUrl = ytUrl;
    return item;
}

function setCurrentDocument(filename, markdown) {
    state.currentMarkdown = markdown;
    state.currentFilename = filename;
    state.currentBaseName = sanitizeBaseName(filename.replace(/\.[^.]+$/, ''));
}

function updateHistory(nextHistory) {
    state.history = replaceHistory(nextHistory);
    renderHistory(elements, state.history, loadFromHistory);
}

function addToHistory(item) {
    state.history = prependHistoryItem(state.history, item);
    renderHistory(elements, state.history, loadFromHistory);
}

function restoreLatestSession() {
    if (!state.history.length) return;

    const latest = state.history[0];
    setCurrentDocument(latest.filename, latest.markdown);
    renderResult(
        elements,
        {
            filename: latest.filename,
            size: latest.size,
            ext: latest.ext,
            markdown: latest.markdown,
            elapsed: latest.time,
        },
        { scroll: false },
    );

    renderHistory(elements, state.history, loadFromHistory);
}

function loadFromHistory(item) {
    setCurrentDocument(item.filename, item.markdown);
    renderResult(elements, {
        filename: item.filename,
        size: item.size,
        ext: item.ext,
        markdown: item.markdown,
        elapsed: item.time,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast(elements, 'Conversao anterior carregada', 'success');
}

async function convertFile(file) {
    if (state.isConverting) return;
    state.isConverting = true;

    const ext = getExt(file.name);
    const { fn, unsupported } = getConverter(file.name);

    if (unsupported) {
        showToast(elements, `Formato .${ext} requer a versao Python do MarkItDown.`, 'warn');
        state.isConverting = false;
        return;
    }

    if (!fn) {
        showToast(elements, `Formato .${ext} nao reconhecido.`, 'error');
        state.isConverting = false;
        return;
    }

    if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp'].includes(ext) && file.size > 10 * 1024 * 1024) {
        showToast(elements, 'Imagem muito grande para OCR (max 10MB).', 'error');
        state.isConverting = false;
        return;
    }

    if (['mp3', 'wav', 'ogg', 'm4a', 'flac', 'aac'].includes(ext) && file.size > 500 * 1024 * 1024) {
        showToast(elements, 'Audio muito grande (max 500MB).', 'error');
        state.isConverting = false;
        return;
    }

    showProgress(elements, `Convertendo ${fmtLabel(ext)}...`, false);

    try {
        const buffer = await file.arrayBuffer();
        const startedAt = performance.now();
        const markdown = await fn(buffer, {
            filename: file.name,
            onProgress: (percentage, label) => updateProgress(elements, percentage, label),
        });
        const elapsed = ((performance.now() - startedAt) / 1000).toFixed(1);

        updateProgress(elements, 100, 'Concluido!');
        setCurrentDocument(file.name, markdown);

        addToHistory(createHistoryItem({
            filename: file.name,
            size: file.size,
            ext,
            markdown,
            elapsed,
        }));

        renderResult(elements, {
            filename: file.name,
            size: file.size,
            ext,
            markdown,
            elapsed,
        });

        window.setTimeout(() => hideProgress(elements), 400);
        showToast(elements, `${fmtLabel(ext)} convertido em ${elapsed}s`, 'success');
    } catch (error) {
        hideProgress(elements);
        console.error('Erro:', error);
        showToast(elements, `Erro: ${error.message}`, 'error');
    } finally {
        state.isConverting = false;
    }
}

async function handleYouTube() {
    if (state.isConverting) return;

    const url = elements.ytUrl.value.trim();
    if (!url) {
        showToast(elements, 'Insira uma URL do YouTube.', 'warn');
        return;
    }

    const lang = elements.ytLang.value;
    state.isConverting = true;
    showProgress(elements, 'Conectando ao servico de legendas...', true);

    try {
        const startedAt = performance.now();
        const markdown = await convertYouTube(
            url,
            lang,
            (percentage, label) => updateProgress(elements, percentage, label),
        );
        const elapsed = ((performance.now() - startedAt) / 1000).toFixed(1);

        updateProgress(elements, 100, 'Concluido!');

        const titleLine = markdown.split('\n').find((line) => line.startsWith('# ')) || '# Video do YouTube';
        const title = sanitizeBaseName(
            titleLine
                .replace(/^#\s+/, '')
                .replace(/[^\w\s()-]/g, '')
                .trim()
                .slice(0, 60),
        );

        const filename = `YouTube - ${title}`;
        setCurrentDocument(filename, markdown);

        addToHistory(createHistoryItem({
            filename,
            size: 0,
            ext: 'youtube',
            markdown,
            elapsed,
            ytUrl: url,
        }));

        renderResult(elements, {
            filename,
            size: 0,
            ext: 'youtube',
            markdown,
            elapsed,
        });

        window.setTimeout(() => hideProgress(elements), 400);
        showToast(elements, 'Legenda do YouTube extraida com sucesso!', 'success');
    } catch (error) {
        hideProgress(elements);
        console.error('Erro YouTube:', error);
        showToast(elements, `YouTube: ${error.message}`, 'error');
    } finally {
        state.isConverting = false;
    }
}

async function copyMarkdown() {
    if (!state.currentMarkdown) return;

    try {
        await navigator.clipboard.writeText(state.currentMarkdown);
    } catch {
        const textarea = document.createElement('textarea');
        textarea.value = state.currentMarkdown;
        textarea.style.cssText = 'position:fixed;left:-9999px';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        textarea.remove();
    }

    showToast(elements, 'Markdown copiado!', 'success');
}

function downloadMarkdown() {
    if (!state.currentMarkdown) return;

    const filename = `${state.currentBaseName || 'convertido'}.md`;
    const blob = new Blob([state.currentMarkdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
    showToast(elements, `${filename} baixado`, 'success');
}

function clearHistory() {
    const latestOnly = state.history.length > 0 ? [state.history[0]] : [];
    updateHistory(latestOnly);
    showToast(elements, 'Historico limpo', 'success');
}

function bindTabs() {
    elements.tabButtons.forEach((button) => {
        button.addEventListener('click', () => switchTab(elements, button.dataset.tab));
    });
}

function bindYouTubeEvents() {
    elements.btnYtTranscribe.addEventListener('click', handleYouTube);
    elements.ytUrl.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') handleYouTube();
    });
    elements.ytUrl.addEventListener('input', (event) => {
        setYouTubeUrlState(elements, Boolean(extractYtId(event.target.value)));
    });
    elements.ytUrl.addEventListener('paste', (event) => {
        window.setTimeout(() => {
            setYouTubeUrlState(elements, Boolean(extractYtId(event.target.value.trim())));
        }, 10);
    });
}

function bindActions() {
    elements.btnCopy.addEventListener('click', copyMarkdown);
    elements.btnDownload.addEventListener('click', downloadMarkdown);
    elements.btnClearHistory.addEventListener('click', clearHistory);
}

function bindUpload() {
    let dragCounter = 0;

    elements.uploadZone.addEventListener('click', () => elements.fileInput.click());
    elements.uploadZone.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            elements.fileInput.click();
        }
    });

    elements.fileInput.addEventListener('change', () => {
        if (elements.fileInput.files.length) {
            convertFile(elements.fileInput.files[0]);
            elements.fileInput.value = '';
        }
    });

    elements.uploadZone.addEventListener('dragenter', (event) => {
        event.preventDefault();
        dragCounter += 1;
        elements.uploadZone.classList.add('drag-over');
    });

    elements.uploadZone.addEventListener('dragleave', (event) => {
        event.preventDefault();
        dragCounter -= 1;
        if (dragCounter <= 0) {
            dragCounter = 0;
            elements.uploadZone.classList.remove('drag-over');
        }
    });

    elements.uploadZone.addEventListener('dragover', (event) => {
        event.preventDefault();
    });

    elements.uploadZone.addEventListener('drop', (event) => {
        event.preventDefault();
        event.stopPropagation();
        dragCounter = 0;
        elements.uploadZone.classList.remove('drag-over');
        if (event.dataTransfer.files.length) {
            convertFile(event.dataTransfer.files[0]);
        }
    });

    document.body.addEventListener('dragover', (event) => event.preventDefault());
    document.body.addEventListener('drop', (event) => {
        event.preventDefault();
        if (event.dataTransfer.files.length) {
            convertFile(event.dataTransfer.files[0]);
        }
    });
}

function bindPasteShortcut() {
    document.addEventListener('paste', (event) => {
        if (document.activeElement === elements.ytUrl) return;

        const text = (event.clipboardData || window.clipboardData).getData('text');
        if (!text || !extractYtId(text)) return;

        elements.ytUrl.value = text.trim();
        setYouTubeUrlState(elements, true);
        showToast(elements, 'URL do YouTube detectada! Clique em Transcrever.', 'info');
    });
}

function initialize() {
    bindTabs();
    bindYouTubeEvents();
    bindActions();
    bindUpload();
    bindPasteShortcut();
    restoreLatestSession();
}

initialize();
