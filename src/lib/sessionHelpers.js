// express-session usa callbacks; estas funções viram Promises para usar com await.

/** Gera uma sessão nova (id novo) e copia para ela o que deve sobreviver ao login. */
function regenerateSession(req, keep = {}) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      Object.assign(req.session, keep);
      resolve();
    });
  });
}

function destroySession(req) {
  return new Promise((resolve, reject) => {
    req.session.destroy((err) => (err ? reject(err) : resolve()));
  });
}

module.exports = { regenerateSession, destroySession };
