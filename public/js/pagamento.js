// Página do Pix: copiar o código e acompanhar o status.
// O navegador só PERGUNTA o status (GET /api/payments/:id, que lê o banco); nunca decide nada (PAG-13).
(function () {
  'use strict';

  var POLL_MS = 3000;
  var section = document.querySelector('[data-payment-id]');
  if (!section) return;

  // Copiar: API da área de transferência; plano B é selecionar o texto para o cliente copiar.
  var copyButton = document.querySelector('[data-copy]');
  var feedback = document.querySelector('[data-copy-feedback]');
  if (copyButton) {
    copyButton.addEventListener('click', function () {
      var field = document.querySelector(copyButton.getAttribute('data-copy'));
      if (!field) return;
      var done = function () {
        if (feedback) feedback.textContent = 'Código copiado!';
      };
      var fallback = function () {
        field.focus();
        field.select();
        try {
          document.execCommand('copy');
          done();
        } catch {
          if (feedback) feedback.textContent = 'Selecione o código e copie (Ctrl+C).';
        }
      };
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(field.value).then(done, fallback);
      } else {
        fallback();
      }
    });
  }

  if (section.getAttribute('data-status') !== 'pending' || !window.fetch) return;

  var id = section.getAttribute('data-payment-id');
  var expiresAt = section.getAttribute('data-expires-at');
  var timer = setInterval(check, POLL_MS);

  function check() {
    // Depois do vencimento, uma última consulta marca como expirado e o polling para.
    var expired = expiresAt && new Date(expiresAt).getTime() <= Date.now();
    fetch('/api/payments/' + encodeURIComponent(id), {
      headers: { Accept: 'application/json' },
      credentials: 'same-origin',
    })
      .then(function (res) {
        if (res.status === 429) {
          // Muitas requisições: espera 30 s antes de voltar a consultar.
          clearInterval(timer);
          setTimeout(function () {
            timer = setInterval(check, POLL_MS);
          }, 30000);
          return null;
        }
        return res.ok ? res.json() : null;
      })
      .then(function (body) {
        if (body && body.status !== 'pending') {
          clearInterval(timer);
          window.location.reload(); // a página do servidor mostra o novo estado
        } else if (expired) {
          clearInterval(timer);
        }
      })
      .catch(function () {
        /* sem rede: tenta de novo no próximo ciclo */
      });
  }
})();
