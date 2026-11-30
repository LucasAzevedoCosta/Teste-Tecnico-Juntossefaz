// Melhoria progressiva: sem JavaScript, os formulários funcionam normalmente (POST + redirecionamento).
// Com JavaScript, "Adicionar ao carrinho" usa fetch e só atualiza o contador, sem recarregar a página.
(function () {
  'use strict';

  var csrfMeta = document.querySelector('meta[name="csrf-token"]');
  var csrf = csrfMeta ? csrfMeta.getAttribute('content') : '';

  function updateCount(count) {
    document.querySelectorAll('[data-cart-count]').forEach(function (el) {
      el.textContent = String(count);
    });
  }

  function showMessage(form, text, isError) {
    var box = form.querySelector('.form-message');
    if (!box) {
      box = document.createElement('p');
      box.className = 'form-message small';
      box.setAttribute('role', 'status');
      form.appendChild(box);
    }
    box.textContent = text;
    box.classList.toggle('form-message--error', Boolean(isError));
  }

  document.addEventListener('submit', function (event) {
    var form = event.target;
    if (!form.matches('[data-cart-form]') || !window.fetch) return;
    event.preventDefault();
    var button = form.querySelector('button');
    if (button) button.disabled = true;

    fetch(form.action, {
      method: 'POST',
      headers: { Accept: 'application/json', 'X-CSRF-Token': csrf },
      credentials: 'same-origin',
    })
      .then(function (res) {
        return res.json().then(function (body) {
          return { ok: res.ok, body: body };
        });
      })
      .then(function (result) {
        if (result.ok) {
          updateCount(result.body.count);
          showMessage(form, 'Adicionado ao carrinho.');
        } else {
          showMessage(form, result.body.error ? result.body.error.message : 'Não deu certo.', true);
        }
      })
      .catch(function () {
        form.submit(); // sem rede ou erro inesperado: cai no envio normal do formulário
      })
      .finally(function () {
        if (button) button.disabled = false;
      });
  });
})();
