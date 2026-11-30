import BeniGo from './store.js';
(function () {
  var form = document.getElementById('loginForm');
  var box = document.getElementById('formError');
  var forgotLink = document.getElementById('forgotLink');
  var resetForm = document.getElementById('resetForm');
  var resetMessage = document.getElementById('resetMessage');
  var resetEmail = document.getElementById('resetEmail');

  var button = form.querySelector('button[type="submit"]');
  var pressed = false;

  /* La connexion ne part que d un appui volontaire sur le bouton : la touche
     Entree et le remplissage automatique du navigateur ne connectent pas.
     Aucune session existante ne renvoie non plus vers le fil des annonces. */
  button.addEventListener('click', function () {
    pressed = true;
  });

  form.addEventListener('keydown', function (event) {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    button.focus();
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    box.hidden = true;
    if (!pressed) return;
    pressed = false;
    button.disabled = true;

    BeniGo.login(
      document.getElementById('identifier').value,
      document.getElementById('password').value
    ).then(function () {
      window.location.href = 'annonces.html';
    }, function (error) {
      button.disabled = false;
      pressed = false;
      box.textContent = error.message;
      box.hidden = false;
    });
  });

  /* Mot de passe oublie : on demande l email du compte, Firebase envoie le
     lien de reinitialisation. Le formulaire de connexion reste au-dessus. */
  forgotLink.addEventListener('click', function (event) {
    event.preventDefault();
    resetForm.hidden = !resetForm.hidden;
    resetMessage.hidden = true;
    if (!resetForm.hidden) {
      if (!resetEmail.value) resetEmail.value = document.getElementById('identifier').value;
      resetEmail.focus();
    }
  });

  resetForm.addEventListener('submit', function (event) {
    event.preventDefault();
    resetMessage.hidden = true;
    var button = document.getElementById('resetBtn');
    button.disabled = true;

    BeniGo.resetPassword(resetEmail.value).then(function () {
      button.disabled = false;
      resetMessage.className = 'alert';
      resetMessage.textContent =
        "Si un compte existe avec cet email, un lien de réinitialisation vient d'être envoyé. " +
        'Vérifiez aussi le dossier des spams.';
      resetMessage.hidden = false;
    }, function (error) {
      button.disabled = false;
      resetMessage.className = 'alert error';
      resetMessage.textContent = error.message;
      resetMessage.hidden = false;
    });
  });
})();
