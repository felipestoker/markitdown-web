# MarkItDown Web

Aplicacao web estatica para converter arquivos locais e legendas do YouTube em Markdown, inteiramente no navegador.

## Estrutura

```text
.
├── assets
│   ├── css
│   │   └── styles.css
│   └── js
│       ├── app.js
│       ├── constants.js
│       ├── converters.js
│       ├── storage.js
│       ├── ui.js
│       └── utils.js
├── index.html
└── README.md
```

## O que mudou

- O `index.html` agora contem apenas a estrutura da interface.
- Os estilos foram extraidos para `assets/css/styles.css`.
- A logica foi separada por responsabilidade em modulos ES.
- O historico de conversoes passou a persistir em `localStorage`.
- O preview de Markdown agora passa por sanitizacao antes de ir para o DOM.
- Os conversores foram padronizados com uma unica assinatura, corrigindo a quebra de PDF/OCR no fluxo principal.

## Como rodar

Use um servidor HTTP simples no diretorio do projeto. Exemplo:

```bash
python3 -m http.server 8080
```

Depois abra `http://localhost:8080`.

## Arquitetura

- `assets/js/app.js`: orquestra estado, eventos e fluxo principal.
- `assets/js/converters.js`: conversores por tipo de arquivo e YouTube.
- `assets/js/ui.js`: renderizacao, tabs, toasts e preview.
- `assets/js/storage.js`: persistencia do historico.
- `assets/js/utils.js`: helpers compartilhados.
