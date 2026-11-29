/* Menu lateral commun a toutes les pages. Le bouton trois traits ouvre le
   panneau. Les actions (acheter, vendre, mes achats, mon profil) ne
   s affichent qu une fois la personne connectee. */
import BeniGo from './store.js';

(function () {
  var opener = document.getElementById('menuBtn');
  var menu = document.getElementById('siteMenu');
  var scrim = document.getElementById('menuScrim');
  var panel = document.getElementById('menuBody');
  var closer = document.getElementById('menuClose');
  if (!opener || !menu || !scrim || !panel) return;

  var page = window.location.pathname.split('/').pop() || 'index.html';

  function item(href, label, hint) {
    var row = document.createElement('li');
    var link = document.createElement('a');
    link.href = href;
    if (href.split('?')[0] === page) link.className = 'active';

    var title = document.createElement('span');
    title.className = 'menu-item-label';
    title.textContent = label;
    link.appendChild(title);

    if (hint) {
      var note = document.createElement('span');
      note.className = 'menu-item-hint';
      note.textContent = hint;
      link.appendChild(note);
    }

    row.appendChild(link);
    return row;
  }

  function logoutRow() {
    var row = document.createElement('li');
    var action = document.createElement('button');
    action.type = 'button';
    action.className = 'menu-item-label';
    action.textContent = 'Se deconnecter';
    action.addEventListener('click', function () {
      BeniGo.logout().then(function () {
        window.location.href = 'index.html';
      });
    });
    row.appendChild(action);
    return row;
  }

  function render(user) {
    panel.innerHTML = '';
    if (!user) {
      panel.appendChild(item('connexion.html', 'Se connecter', 'Acceder a votre compte'));
      panel.appendChild(item('inscription.html', 'Creer un compte', 'Gratuit, moins d une minute'));
      return;
    }
    panel.appendChild(item('annonces.html', 'Acheter un article', 'Parcourir les annonces du moment'));
    panel.appendChild(item('publier.html', 'Vendre et publier', 'Deposer une annonce avec photos'));
    panel.appendChild(item('profil.html', 'Mes achats et mes ventes', 'Suivre une commande et sa remise'));
    panel.appendChild(item('profil.html', 'Mon profil', 'Nom, telephone et abonnement vendeur'));
    panel.appendChild(logoutRow());
  }

  function setOpen(state) {
    menu.classList.toggle('open', state);
    menu.setAttribute('aria-hidden', state ? 'false' : 'true');
    opener.setAttribute('aria-expanded', state ? 'true' : 'false');
    scrim.hidden = !state;
    document.body.style.overflow = state ? 'hidden' : '';
  }

  opener.addEventListener('click', function () { setOpen(true); });
  if (closer) closer.addEventListener('click', function () { setOpen(false); });
  scrim.addEventListener('click', function () { setOpen(false); });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') setOpen(false);
  });
  menu.addEventListener('click', function (event) {
    var link = event.target.closest ? event.target.closest('a') : null;
    if (link) setOpen(false);
  });

  render(null);
  BeniGo.me().then(render, function () {});
})();
