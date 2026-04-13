import { INVIDIOUS_INSTANCES, UNSUPPORTED_EXTENSIONS } from './constants.js';
import {
    escapeMarkdownTableCell,
    fmtDuration,
    fmtTimestamp,
    formatLocaleNumber,
    getExt,
} from './utils.js';

function resolveProgress(options = {}) {
    return typeof options.onProgress === 'function' ? options.onProgress : null;
}

function resolveLibrary(name) {
    const lib = window[name];
    if (!lib) {
        throw new Error(`Dependencia ausente: ${name}.`);
    }
    return lib;
}

export function setupPdfWorker() {
    const pdfjsLib = window.pdfjsLib;
    if (pdfjsLib) {
        pdfjsLib.GlobalWorkerOptions.workerSrc =
            'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    }
}

async function convertPDF(buffer, options = {}) {
    const onProgress = resolveProgress(options);
    const pdfjsLib = resolveLibrary('pdfjsLib');
    const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
    const totalPages = pdf.numPages;
    let markdown = '';

    for (let pageIndex = 1; pageIndex <= totalPages; pageIndex += 1) {
        onProgress?.((pageIndex / totalPages) * 100, `Pagina ${pageIndex} de ${totalPages}...`);
        const page = await pdf.getPage(pageIndex);
        const content = await page.getTextContent();

        if (pageIndex > 1) markdown += '\n\n---\n\n';

        const groups = [];
        let currentGroup = { y: null, items: [] };

        for (const item of content.items) {
            if (!item.str && !item.hasEOL) continue;

            const y = Math.round(item.transform[5]);
            if (currentGroup.y === null || Math.abs(y - currentGroup.y) > 3) {
                if (currentGroup.items.length) groups.push(currentGroup);
                currentGroup = { y, items: [] };
            }

            currentGroup.items.push(item);
        }

        if (currentGroup.items.length) groups.push(currentGroup);

        for (const group of groups) {
            const text = group.items.map((item) => item.str).join(' ').trim();
            if (!text) continue;

            const fontSize = group.items[0]?.height || 12;
            if (fontSize >= 22) markdown += `# ${text}\n\n`;
            else if (fontSize >= 18) markdown += `## ${text}\n\n`;
            else if (fontSize >= 15) markdown += `### ${text}\n\n`;
            else if (fontSize >= 13) markdown += `#### ${text}\n\n`;
            else markdown += `${text}\n\n`;
        }
    }

    return markdown.trim();
}

async function convertDOCX(buffer) {
    const mammoth = resolveLibrary('mammoth');
    const result = await mammoth.convertToMarkdown({ arrayBuffer: buffer });
    return result.value;
}

async function convertSpreadsheet(buffer, options = {}) {
    const { filename = '' } = options;
    const ext = getExt(filename);
    const XLSX = resolveLibrary('XLSX');
    const workbook = XLSX.read(buffer, {
        type: 'array',
        delimiter: ext === 'tsv' ? '\t' : ',',
    });

    let markdown = '';

    for (const name of workbook.SheetNames) {
        if (workbook.SheetNames.length > 1) markdown += `## ${name}\n\n`;

        const data = XLSX.utils.sheet_to_json(workbook.Sheets[name], { header: 1, defval: '' });
        if (!data.length) continue;

        const headers = data[0].map((cell) => escapeMarkdownTableCell(cell));
        markdown += `| ${headers.join(' | ')} |\n`;
        markdown += `| ${headers.map(() => '---').join(' | ')} |\n`;

        for (let rowIndex = 1; rowIndex < data.length; rowIndex += 1) {
            const row = data[rowIndex].map((cell) => escapeMarkdownTableCell(cell));
            markdown += `| ${row.join(' | ')} |\n`;
        }

        markdown += '\n';
    }

    return markdown.trim();
}

async function convertPPTX(buffer) {
    const JSZip = resolveLibrary('JSZip');
    const zip = await JSZip.loadAsync(buffer);
    let markdown = '';
    let slideNumber = 1;

    const slides = Object.keys(zip.files)
        .filter((file) => /^ppt\/slides\/slide\d+\.xml$/.test(file))
        .sort((left, right) => {
            const leftNumber = parseInt(left.match(/slide(\d+)/)[1], 10);
            const rightNumber = parseInt(right.match(/slide(\d+)/)[1], 10);
            return leftNumber - rightNumber;
        });

    if (!slides.length) return '# Apresentacao vazia\n';

    for (const slideFile of slides) {
        const xml = await zip.files[slideFile].async('string');
        const texts = [];
        const matcher = /<a:t>([^<]*)<\/a:t>/g;
        let match;

        while ((match = matcher.exec(xml)) !== null) {
            const text = match[1].trim();
            if (text) texts.push(text);
        }

        markdown += `## Slide ${slideNumber}\n\n`;
        markdown += texts.length ? texts.join('\n\n') : '_Slide sem texto._';

        if (slideNumber < slides.length) markdown += '\n\n---\n\n';
        slideNumber += 1;
    }

    return markdown.trim();
}

async function convertText(buffer) {
    return new TextDecoder('utf-8').decode(buffer);
}

async function convertJSON(buffer) {
    const object = JSON.parse(new TextDecoder('utf-8').decode(buffer));
    return jsonToMarkdown(object, 0);
}

function jsonToMarkdown(value, depth) {
    let markdown = '';

    if (Array.isArray(value)) {
        if (!value.length) return '_Array vazio_\n';

        for (const item of value) {
            if (typeof item === 'object' && item !== null) {
                markdown += `${jsonToMarkdown(item, depth + 1)}\n`;
            } else {
                markdown += `- ${String(item)}\n`;
            }
        }

        return markdown;
    }

    if (typeof value === 'object' && value !== null) {
        const entries = Object.entries(value);
        if (!entries.length) return '_Objeto vazio_\n';

        if (depth < 3) {
            const allPrimitive = entries.every(([, entryValue]) => typeof entryValue !== 'object' || entryValue === null);

            if (allPrimitive && entries.length > 1) {
                markdown += '| Chave | Valor |\n| --- | --- |\n';
                for (const [key, entryValue] of entries) {
                    const normalized = entryValue === null ? '_null_' : escapeMarkdownTableCell(entryValue);
                    markdown += `| \`${key}\` | ${normalized} |\n`;
                }
                markdown += '\n';
            } else {
                for (const [key, entryValue] of entries) {
                    if (typeof entryValue === 'object' && entryValue !== null) {
                        markdown += `### ${key}\n\n${jsonToMarkdown(entryValue, depth + 1)}`;
                    } else {
                        markdown += `**${key}:** ${entryValue === null ? '_null_' : `\`${String(entryValue)}\``}\n\n`;
                    }
                }
            }
        } else {
            for (const [key, entryValue] of entries) {
                const normalized = typeof entryValue === 'object'
                    ? JSON.stringify(entryValue)
                    : `\`${String(entryValue)}\``;
                markdown += `**${key}:** ${normalized}\n\n`;
            }
        }

        return markdown;
    }

    return `${String(value)}\n`;
}

async function convertHTML(buffer) {
    const documentNode = new DOMParser().parseFromString(
        new TextDecoder('utf-8').decode(buffer),
        'text/html',
    );

    documentNode.querySelectorAll('script,style,noscript').forEach((element) => element.remove());
    return htmlToMarkdown(documentNode.body || documentNode.documentElement);
}

function htmlToMarkdown(element) {
    let markdown = '';

    for (const node of element.childNodes) {
        if (node.nodeType === Node.TEXT_NODE) {
            markdown += node.textContent;
            continue;
        }

        if (node.nodeType !== Node.ELEMENT_NODE) continue;

        const tag = node.tagName.toLowerCase();
        switch (tag) {
            case 'h1':
                markdown += `\n# ${node.textContent.trim()}\n\n`;
                break;
            case 'h2':
                markdown += `\n## ${node.textContent.trim()}\n\n`;
                break;
            case 'h3':
                markdown += `\n### ${node.textContent.trim()}\n\n`;
                break;
            case 'h4':
                markdown += `\n#### ${node.textContent.trim()}\n\n`;
                break;
            case 'h5':
                markdown += `\n##### ${node.textContent.trim()}\n\n`;
                break;
            case 'h6':
                markdown += `\n###### ${node.textContent.trim()}\n\n`;
                break;
            case 'p':
                markdown += `${htmlToMarkdown(node)}\n\n`;
                break;
            case 'strong':
            case 'b':
                markdown += `**${htmlToMarkdown(node)}**`;
                break;
            case 'em':
            case 'i':
                markdown += `*${htmlToMarkdown(node)}*`;
                break;
            case 'code':
                markdown += node.parentElement?.tagName.toLowerCase() === 'pre'
                    ? node.textContent
                    : `\`${node.textContent}\``;
                break;
            case 'pre':
                markdown += `\n\`\`\`\n${node.textContent}\n\`\`\`\n\n`;
                break;
            case 'a':
                markdown += `[${node.textContent}](${node.getAttribute('href') || ''})`;
                break;
            case 'img':
                markdown += `![${node.getAttribute('alt') || ''}](${node.getAttribute('src') || ''})`;
                break;
            case 'ul':
                markdown += `\n${htmlListToMarkdown(node, '-')}\n`;
                break;
            case 'ol':
                markdown += `\n${htmlListToMarkdown(node, '1.')}\n`;
                break;
            case 'br':
                markdown += '\n';
                break;
            case 'hr':
                markdown += '\n---\n\n';
                break;
            case 'blockquote':
                markdown += `\n> ${htmlToMarkdown(node).replace(/\n/g, '\n> ')}\n\n`;
                break;
            case 'table':
                markdown += `${htmlTableToMarkdown(node)}\n`;
                break;
            default:
                markdown += htmlToMarkdown(node);
                break;
        }
    }

    return markdown;
}

function htmlListToMarkdown(element, prefix) {
    let markdown = '';
    let index = 1;

    for (const child of element.children) {
        if (child.tagName.toLowerCase() !== 'li') continue;
        const marker = prefix === '-' ? '-' : `${index}.`;
        markdown += `${marker} ${htmlToMarkdown(child).trim()}\n`;
        index += 1;
    }

    return markdown;
}

function htmlTableToMarkdown(table) {
    const rows = table.querySelectorAll('tr');
    if (!rows.length) return '';

    let markdown = '';
    rows.forEach((row, rowIndex) => {
        const cells = row.querySelectorAll('th,td');
        const values = Array.from(cells).map((cell) => escapeMarkdownTableCell(cell.textContent.trim()));
        markdown += `| ${values.join(' | ')} |\n`;

        if (rowIndex === 0) {
            markdown += `| ${values.map(() => '---').join(' | ')} |\n`;
        }
    });

    return markdown;
}

async function convertXML(buffer) {
    const text = new TextDecoder('utf-8').decode(buffer);
    const documentNode = new DOMParser().parseFromString(text, 'text/xml');
    if (documentNode.querySelector('parsererror')) {
        return `\`\`\`xml\n${text}\n\`\`\`\n\n_Erro ao parsear XML._`;
    }
    return xmlToMarkdown(documentNode.documentElement, 0);
}

function xmlToMarkdown(node, depth) {
    if (node.nodeType === Node.TEXT_NODE) {
        const text = node.textContent.trim();
        return text ? `${text}\n` : '';
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return '';

    let markdown = '';
    const children = Array.from(node.childNodes).filter((child) => {
        if (child.nodeType === Node.TEXT_NODE) return child.textContent.trim();
        return child.nodeType === Node.ELEMENT_NODE;
    });

    if (children.length === 1 && children[0].nodeType === Node.TEXT_NODE) {
        markdown += `**<${node.tagName}>**: ${children[0].textContent.trim()}\n\n`;
    } else if (children.length > 0) {
        markdown += `${'#'.repeat(Math.min(depth + 2, 6))} <${node.tagName}>\n\n`;

        if (node.attributes.length) {
            markdown += '**Atributos:**\n\n';
            for (const attribute of node.attributes) {
                markdown += `- \`${attribute.name}\`: \`${attribute.value}\`\n`;
            }
            markdown += '\n';
        }

        for (const child of children) {
            markdown += xmlToMarkdown(child, depth + 1);
        }
    } else {
        markdown += `**<${node.tagName}>**\n\n`;
    }

    return markdown;
}

async function convertImage(buffer, options = {}) {
    const onProgress = resolveProgress(options);
    const Tesseract = resolveLibrary('Tesseract');

    onProgress?.(5, 'Inicializando OCR...');
    const worker = await Tesseract.createWorker('eng', 1, {
        logger: (message) => {
            if (message.status === 'recognizing text') {
                onProgress?.(5 + (message.progress * 90), 'Reconhecendo texto...');
            } else if (message.status === 'loading language traineddata') {
                onProgress?.(message.progress * 5, 'Baixando dados de idioma...');
            }
        },
    });

    const result = await worker.recognize(new Uint8Array(buffer));
    await worker.terminate();

    const text = result.data.text.trim();
    if (!text) return '_Nenhum texto detectado na imagem._';

    return `# Texto extraido da imagem\n\n${text}`;
}

async function convertAudio(buffer, options = {}) {
    const { filename = 'audio' } = options;
    const onProgress = resolveProgress(options);

    if (typeof WebAssembly === 'undefined') {
        throw new Error('WebAssembly nao suportado. Use um navegador moderno.');
    }

    const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextCtor) {
        throw new Error('AudioContext nao disponivel.');
    }

    onProgress?.(2, 'Decodificando audio...');
    let audioData;
    let duration = 0;

    try {
        const audioContext = new AudioContextCtor({ sampleRate: 16000 });
        await audioContext.resume();
        const audioBuffer = await audioContext.decodeAudioData(buffer.slice(0));
        duration = audioBuffer.duration;
        audioData = audioBuffer.getChannelData(0);
        await audioContext.close();
    } catch (error) {
        throw new Error(`Nao foi possivel decodificar o audio. Formato pode nao ser suportado: ${error.message}`);
    }

    if (duration > 1800) {
        throw new Error('Audio muito longo (max 30 minutos). Divida em partes menores.');
    }

    onProgress?.(5, 'Carregando motor Whisper (primeira vez: ~75MB)...');
    let pipeline;

    try {
        const module = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3');
        pipeline = module.pipeline;
    } catch {
        throw new Error('Nao foi possivel carregar Transformers.js. Verifique sua conexao.');
    }

    onProgress?.(7, 'Baixando modelo Whisper...');
    let transcriber;

    try {
        transcriber = await pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny', {
            dtype: 'q8',
            progress_callback: (progress) => {
                if (progress.status === 'download' && progress.total) {
                    const loaded = (progress.loaded / 1048576).toFixed(1);
                    const total = (progress.total / 1048576).toFixed(1);
                    onProgress?.(
                        7 + ((progress.loaded / progress.total) * 80),
                        `Baixando modelo: ${loaded}MB / ${total}MB`,
                    );
                } else if (progress.status === 'progress') {
                    onProgress?.(87 + (progress.progress * 8), 'Carregando modelo na memoria...');
                } else if (progress.status === 'ready') {
                    onProgress?.(95, '');
                }
            },
        });
    } catch (error) {
        throw new Error(`Erro ao carregar modelo Whisper: ${error.message}`);
    }

    onProgress?.(95, 'Transcrevendo audio...');
    const result = await transcriber(audioData, {
        return_timestamps: 'word',
        chunk_length_s: 30,
        stride_length_s: 5,
    });

    let markdown = '# Transcricao de Audio\n\n';
    markdown += `> **Arquivo:** ${filename}\n`;
    markdown += `> **Duracao:** ${fmtDuration(duration)}\n\n---\n\n`;

    if (result.chunks && result.chunks.length > 0) {
        let currentMinute = -1;

        for (const chunk of result.chunks) {
            const timestamp = chunk.timestamp;
            if (!timestamp || timestamp[0] == null) {
                markdown += `${chunk.text} `;
                continue;
            }

            const seconds = timestamp[0];
            const minute = Math.floor(seconds / 60);

            if (minute !== currentMinute && minute % 2 === 0) {
                markdown += `\n**[${fmtTimestamp(seconds)}]** `;
                currentMinute = minute;
            }

            markdown += `${chunk.text} `;
        }

        markdown = markdown.trim();
    } else {
        markdown += result.text || '_Nenhum texto transcrito._';
    }

    return markdown;
}

async function fetchWithTimeout(url, timeoutMs, responseType = 'json') {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);

    try {
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) return null;
        return responseType === 'text'
            ? await response.text()
            : await response.json();
    } finally {
        window.clearTimeout(timeoutId);
    }
}

export function extractYtId(input) {
    const value = input.trim();
    if (!value) return null;

    try {
        const url = new URL(value);
        const host = url.hostname.replace(/^www\./, '');

        if (host === 'youtu.be') {
            const id = url.pathname.split('/').filter(Boolean)[0];
            return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
        }

        if (host.endsWith('youtube.com')) {
            if (url.pathname === '/watch') {
                const id = url.searchParams.get('v');
                return /^[a-zA-Z0-9_-]{11}$/.test(id || '') ? id : null;
            }

            const pathParts = url.pathname.split('/').filter(Boolean);
            const candidate = pathParts[1];
            if (['embed', 'shorts', 'live'].includes(pathParts[0]) && /^[a-zA-Z0-9_-]{11}$/.test(candidate || '')) {
                return candidate;
            }
        }
    } catch {
        // Fallback regex below.
    }

    const fallbackPatterns = [
        /(?:youtube\.com\/watch\?v=)([a-zA-Z0-9_-]{11})/,
        /(?:youtu\.be\/)([a-zA-Z0-9_-]{11})/,
        /(?:youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
        /(?:youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/,
        /(?:youtube\.com\/live\/)([a-zA-Z0-9_-]{11})/,
    ];

    for (const pattern of fallbackPatterns) {
        const match = value.match(pattern);
        if (match) return match[1];
    }

    return null;
}

export async function convertYouTube(url, lang, onProgress) {
    const videoId = extractYtId(url);
    if (!videoId) {
        throw new Error('URL do YouTube invalida. Use formatos como youtube.com/watch?v=... ou youtu.be/...');
    }

    let videoData = null;
    let captionsData = null;
    let usedInstance = null;

    onProgress?.(10, 'Buscando legendas via servico Invidious...');

    for (let index = 0; index < INVIDIOUS_INSTANCES.length; index += 1) {
        const instance = INVIDIOUS_INSTANCES[index];
        onProgress?.(
            10 + ((index / INVIDIOUS_INSTANCES.length) * 30),
            `Tentando instancia ${index + 1}/${INVIDIOUS_INSTANCES.length}...`,
        );

        try {
            const [videoResponse, captionsResponse] = await Promise.all([
                fetchWithTimeout(`${instance}/api/v1/videos/${videoId}`, 6000, 'json'),
                fetchWithTimeout(`${instance}/api/v1/captions/${videoId}`, 6000, 'json'),
            ]);

            if (!videoResponse || !captionsResponse) continue;

            videoData = videoResponse;
            captionsData = captionsResponse;
            usedInstance = instance;
            break;
        } catch {
            // Try next instance.
        }
    }

    if (!captionsData || !captionsData.captions?.length) {
        throw new Error('Nenhuma legenda encontrada para este video. O video pode nao ter legendas ou estar privado.');
    }

    onProgress?.(50, 'Selecionando legenda...');

    let caption = null;
    if (lang) {
        caption = captionsData.captions.find((item) => item.language_code === lang)
            || captionsData.captions.find((item) => item.language_code.startsWith(lang.split('-')[0]));
    }

    if (!caption) {
        caption = captionsData.captions.find((item) => item.language_code.startsWith('pt'))
            || captionsData.captions.find((item) => item.language_code.startsWith('en'))
            || captionsData.captions[0];
    }

    onProgress?.(60, `Baixando legenda: ${caption.label || caption.language_code}...`);
    const vttText = await fetchWithTimeout(`${usedInstance}${caption.url}`, 10000, 'text');

    if (!vttText) {
        throw new Error('Nao foi possivel baixar o conteudo da legenda. Tente novamente.');
    }

    onProgress?.(80, 'Formatando Markdown...');
    return vttToMarkdown(vttText, videoData, caption);
}

function vttToMarkdown(vtt, videoData, caption) {
    const lines = vtt.split('\n');
    let markdown = `# ${videoData?.title || 'Video do YouTube'}\n\n`;

    markdown += `> **Canal:** ${videoData?.author || 'Desconhecido'}\n`;
    markdown += `> **Idioma da legenda:** ${caption.label || caption.language_code}\n`;

    if (videoData?.lengthSeconds) {
        markdown += `> **Duracao:** ${fmtDuration(videoData.lengthSeconds)}\n`;
    }
    if (videoData?.viewCount) {
        markdown += `> **Visualizacoes:** ${formatLocaleNumber(videoData.viewCount)}\n`;
    }
    if (videoData?.likeCount) {
        markdown += `> **Curtidas:** ${formatLocaleNumber(videoData.likeCount)}\n`;
    }
    if (videoData?.description) {
        const description = videoData.description.trim().slice(0, 400);
        if (description) {
            markdown += `> **Descricao:** ${description}${videoData.description.length > 400 ? '...' : ''}\n`;
        }
    }

    markdown += '\n---\n\n';

    let index = 0;
    let blockText = [];
    let blockTimestamp = '';
    let lastPrintedBlock = '';

    while (index < lines.length) {
        const line = lines[index].trim();

        if (
            line === ''
            || line.startsWith('WEBVTT')
            || line.startsWith('NOTE')
            || line.startsWith('Kind:')
            || line.startsWith('Language:')
        ) {
            index += 1;
            continue;
        }

        const timestampMatch = line.match(/(\d{2}:\d{2}:\d{2}\.\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}\.\d{3})/);
        if (!timestampMatch) {
            index += 1;
            continue;
        }

        if (blockText.length) {
            const normalized = blockText.join(' ').trim();
            if (normalized && normalized !== lastPrintedBlock) {
                markdown += `**[${blockTimestamp}]** ${normalized}\n\n`;
                lastPrintedBlock = normalized;
            }
        }

        blockTimestamp = timestampMatch[1];
        blockText = [];
        index += 1;

        while (
            index < lines.length
            && lines[index].trim() !== ''
            && !lines[index].match(/\d{2}:\d{2}:\d{2}\.\d{3}\s*-->/)
        ) {
            const cleanLine = lines[index].trim().replace(/<[^>]+>/g, '').trim();
            if (cleanLine) blockText.push(cleanLine);
            index += 1;
        }
    }

    if (blockText.length) {
        const normalized = blockText.join(' ').trim();
        if (normalized && normalized !== lastPrintedBlock) {
            markdown += `**[${blockTimestamp}]** ${normalized}\n\n`;
        }
    }

    return markdown;
}

const converters = {
    pdf: convertPDF,
    docx: convertDOCX,
    xlsx: convertSpreadsheet,
    xls: convertSpreadsheet,
    csv: convertSpreadsheet,
    tsv: convertSpreadsheet,
    pptx: convertPPTX,
    txt: convertText,
    md: convertText,
    log: convertText,
    json: convertJSON,
    html: convertHTML,
    htm: convertHTML,
    xml: convertXML,
    jpg: convertImage,
    jpeg: convertImage,
    png: convertImage,
    gif: convertImage,
    bmp: convertImage,
    webp: convertImage,
    mp3: convertAudio,
    wav: convertAudio,
    ogg: convertAudio,
    m4a: convertAudio,
    flac: convertAudio,
    aac: convertAudio,
};

export function getConverter(filename) {
    const ext = getExt(filename);
    if (UNSUPPORTED_EXTENSIONS.includes(ext)) {
        return { fn: null, unsupported: true, ext };
    }

    return { fn: converters[ext] || null, unsupported: false, ext };
}
