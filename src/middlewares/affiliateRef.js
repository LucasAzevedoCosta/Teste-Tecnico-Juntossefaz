// Link de afiliado: ?ref=codigo grava um cookie httpOnly de 30 dias (AFFILIATE_COOKIE_DAYS).
// O valor do cookie não é confiável: o checkout confere no banco se o afiliado existe, está ativo
// e não é o próprio comprador (PAG-37).
const CODE = /^[a-z0-9-]{3,20}$/; // mesmo formato do CHECK da tabela affiliates
const COOKIE = 'estante.ref';

function readCookie(req, name) {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) {
      try {
        return decodeURIComponent(rest.join('='));
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

function affiliateRef({ config }) {
  return (req, res, next) => {
    const fromQuery = typeof req.query.ref === 'string' ? req.query.ref.toLowerCase() : undefined;
    if (req.method === 'GET' && fromQuery && CODE.test(fromQuery)) {
      res.cookie(COOKIE, fromQuery, {
        httpOnly: true,
        sameSite: 'lax',
        secure: config.isProduction,
        maxAge: config.affiliateCookieDays * 24 * 60 * 60 * 1000,
      });
      req.affiliateRef = fromQuery;
      return next();
    }
    const fromCookie = readCookie(req, COOKIE);
    req.affiliateRef = fromCookie && CODE.test(fromCookie) ? fromCookie : undefined;
    next();
  };
}

module.exports = { affiliateRef };
