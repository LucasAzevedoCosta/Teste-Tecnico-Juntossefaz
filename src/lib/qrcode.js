// QR Code do Pix gerado no servidor como imagem PNG em data URL (a CSP permite img-src data:).
const QRCode = require('qrcode');

function qrDataUrl(text) {
  return QRCode.toDataURL(text, { errorCorrectionLevel: 'M', margin: 1, width: 240 });
}

module.exports = { qrDataUrl };
