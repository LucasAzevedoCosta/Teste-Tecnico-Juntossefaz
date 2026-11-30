// Gera os arquivos de exemplo do seed a partir de db/seeds/data.js:
//   db/seeds/ebooks/<slug>.pdf  -> PDF fictício de 1 página (copiado pelo seed para STORAGE_DIR)
//   public/img/capas/<slug>.svg -> capa do catálogo
// Rode só quando mudar a lista de produtos: node scripts/gerarArquivosDoSeed.js
const fs = require('fs');
const path = require('path');
const { PRODUCTS } = require('../db/seeds/data');

const ROOT = path.join(__dirname, '..');
const EBOOKS_DIR = path.join(ROOT, 'db', 'seeds', 'ebooks');
const COVERS_DIR = path.join(ROOT, 'public', 'img', 'capas');

// ---------- PDF mínimo (texto em Helvetica, acentos em WinAnsi/latin1) ----------
const pdfText = (text) => text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

function buildPdf(product) {
  const lines = [
    [24, 760, product.title],
    [13, 732, product.author],
    [11, 690, 'E-book fictício de exemplo do Estante Pix.'],
    [11, 672, product.description],
    [11, 640, 'Arquivo entregue só depois do pagamento aprovado.'],
  ];
  const content = lines
    .map(([size, y, text]) => `BT /F1 ${size} Tf 56 ${y} Td (${pdfText(text)}) Tj ET`)
    .join('\n');
  const contentBytes = Buffer.from(content, 'latin1');

  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    null, // conteúdo (stream), montado abaixo
  ];

  const chunks = [Buffer.from('%PDF-1.4\n', 'latin1')];
  const offsets = [];
  let size = chunks[0].length;
  objects.forEach((body, index) => {
    offsets.push(size);
    const chunk =
      body === null
        ? Buffer.concat([
            Buffer.from(`${index + 1} 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`),
            contentBytes,
            Buffer.from('\nendstream\nendobj\n'),
          ])
        : Buffer.from(`${index + 1} 0 obj\n${body}\nendobj\n`, 'latin1');
    chunks.push(chunk);
    size += chunk.length;
  });

  const xref = [
    'xref',
    `0 ${objects.length + 1}`,
    '0000000000 65535 f ',
    ...offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n `),
    'trailer',
    `<< /Size ${objects.length + 1} /Root 1 0 R >>`,
    'startxref',
    String(size),
    '%%EOF',
    '',
  ].join('\n');
  chunks.push(Buffer.from(xref, 'latin1'));
  return Buffer.concat(chunks);
}

// ---------- capa SVG ----------
const xml = (text) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function wrap(text, max = 16) {
  const lines = [];
  let line = '';
  for (const word of text.split(' ')) {
    if (line && `${line} ${word}`.length > max) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function buildCover(product) {
  const title = wrap(product.title)
    .map((line, i) => `<tspan x="28" dy="${i === 0 ? 0 : 38}">${xml(line)}</tspan>`)
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 400" role="img" aria-label="${xml(product.title)}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${product.color}"/>
      <stop offset="1" stop-color="#111827"/>
    </linearGradient>
  </defs>
  <rect width="300" height="400" fill="url(#g)"/>
  <rect x="16" y="16" width="268" height="368" fill="none" stroke="#ffffff" stroke-opacity=".35" stroke-width="2" rx="6"/>
  <text x="28" y="62" font-family="Arial, Helvetica, sans-serif" font-size="13" font-weight="700" letter-spacing="2" fill="#ffffff" fill-opacity=".8">${xml(product.format.toUpperCase())} · ${xml(product.category.toUpperCase())}</text>
  <text x="28" y="140" font-family="Georgia, 'Times New Roman', serif" font-size="32" font-weight="700" fill="#ffffff">${title}</text>
  <text x="28" y="352" font-family="Arial, Helvetica, sans-serif" font-size="16" fill="#ffffff">${xml(product.author)}</text>
</svg>
`;
}

fs.mkdirSync(EBOOKS_DIR, { recursive: true });
fs.mkdirSync(COVERS_DIR, { recursive: true });
for (const product of PRODUCTS) {
  fs.writeFileSync(path.join(EBOOKS_DIR, product.fileKey), buildPdf(product));
  fs.writeFileSync(path.join(COVERS_DIR, `${product.slug}.svg`), buildCover(product));
}
console.log(
  `${PRODUCTS.length} PDFs em db/seeds/ebooks e ${PRODUCTS.length} capas em public/img/capas`,
);
