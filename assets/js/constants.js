export const STORAGE_KEY = 'markitdown-history-v1';
export const MAX_HISTORY_ITEMS = 12;

export const FORMAT_COLORS = {
    pdf: { bg: 'rgba(239,68,68,.1)', fg: '#fca5a5' },
    docx: { bg: 'rgba(59,130,246,.1)', fg: '#93c5fd' },
    xlsx: { bg: 'rgba(16,185,129,.1)', fg: '#6ee7b7' },
    xls: { bg: 'rgba(16,185,129,.1)', fg: '#6ee7b7' },
    csv: { bg: 'rgba(168,85,247,.1)', fg: '#c4b5fd' },
    tsv: { bg: 'rgba(168,85,247,.1)', fg: '#c4b5fd' },
    pptx: { bg: 'rgba(245,158,11,.1)', fg: '#fcd34d' },
    json: { bg: 'rgba(236,72,153,.1)', fg: '#f9a8d4' },
    html: { bg: 'rgba(20,184,166,.1)', fg: '#5eead4' },
    htm: { bg: 'rgba(20,184,166,.1)', fg: '#5eead4' },
    xml: { bg: 'rgba(148,163,184,.1)', fg: '#cbd5e1' },
    txt: { bg: 'rgba(148,163,184,.1)', fg: '#cbd5e1' },
    md: { bg: 'rgba(148,163,184,.1)', fg: '#cbd5e1' },
    log: { bg: 'rgba(148,163,184,.1)', fg: '#cbd5e1' },
    jpg: { bg: 'rgba(251,146,60,.1)', fg: '#fdba74' },
    jpeg: { bg: 'rgba(251,146,60,.1)', fg: '#fdba74' },
    png: { bg: 'rgba(251,146,60,.1)', fg: '#fdba74' },
    gif: { bg: 'rgba(251,146,60,.1)', fg: '#fdba74' },
    bmp: { bg: 'rgba(251,146,60,.1)', fg: '#fdba74' },
    webp: { bg: 'rgba(251,146,60,.1)', fg: '#fdba74' },
    mp3: { bg: 'rgba(244,63,94,.1)', fg: '#fda4af' },
    wav: { bg: 'rgba(244,63,94,.1)', fg: '#fda4af' },
    ogg: { bg: 'rgba(244,63,94,.1)', fg: '#fda4af' },
    m4a: { bg: 'rgba(244,63,94,.1)', fg: '#fda4af' },
    flac: { bg: 'rgba(244,63,94,.1)', fg: '#fda4af' },
    aac: { bg: 'rgba(244,63,94,.1)', fg: '#fda4af' },
    youtube: { bg: 'rgba(239,68,68,.1)', fg: '#fca5a5' },
};

export const FORMAT_LABELS = {
    pdf: 'PDF',
    docx: 'Word',
    xlsx: 'Excel',
    xls: 'Excel',
    csv: 'CSV',
    tsv: 'TSV',
    pptx: 'PowerPoint',
    json: 'JSON',
    html: 'HTML',
    htm: 'HTML',
    xml: 'XML',
    txt: 'Texto',
    md: 'Markdown',
    log: 'Log',
    jpg: 'Imagem',
    jpeg: 'Imagem',
    png: 'Imagem',
    gif: 'Imagem',
    bmp: 'Imagem',
    webp: 'Imagem',
    mp3: 'Audio',
    wav: 'Audio',
    ogg: 'Audio',
    m4a: 'Audio',
    flac: 'Audio',
    aac: 'Audio',
    youtube: 'YouTube',
};

export const UNSUPPORTED_EXTENSIONS = ['doc', 'ppt', 'mp4', 'avi', 'mov', 'mkv'];

export const INVIDIOUS_INSTANCES = [
    'https://inv.nadeko.net',
    'https://invidious.nerdvpn.de',
    'https://iv.ggtyler.dev',
    'https://invidious.protokolla.fi',
    'https://inv.tux.pizza',
    'https://invidious.jing.rocks',
    'https://yt.cdaut.de',
    'https://invidious.privacyredirect.com',
];

export const PREVIEW_BLOCKED_TAGS = [
    'script',
    'iframe',
    'object',
    'embed',
    'style',
    'link',
    'meta',
    'base',
    'form',
    'input',
    'button',
    'textarea',
    'select',
    'option',
];

export function createInitialState() {
    return {
        currentMarkdown: '',
        currentFilename: '',
        currentBaseName: '',
        history: [],
        isConverting: false,
    };
}
