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

  function item(href, label, hint, count) {
    var row = document.createElement('li');
    var link = document.createElement('a');
    link.href = href;
    if (href.split('?')[0] === page) link.className = 'active';

    var title = document.createElement('span');
    title.className = 'menu-item-label';
    title.textContent = label;
    link.appendChild(title);

    if (count) {
      var badge = document.createElement('span');
      badge.className = 'menu-count';
      badge.textContent = String(count);
      link.appendChild(badge);
    }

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
    action.textContent = 'Se déconnecter';
    action.addEventListener('click', function () {
      BeniGo.logout().then(function () {
        window.location.href = 'index.html';
      });
    });
    row.appendChild(action);
    return row;
  }

  function render(user, unseen) {
    panel.innerHTML = '';
    if (!user) {
      panel.appendChild(item('connexion.html', 'Se connecter', 'Accéder à votre compte'));
      panel.appendChild(item('inscription.html', 'Créer un compte', "Gratuit, moins d'une minute"));
      return;
    }
    panel.appendChild(item('annonces.html', 'Acheter un article', 'Parcourir les annonces du moment'));
    panel.appendChild(item('publier.html', 'Vendre et publier', 'Déposer une annonce avec photos'));
    panel.appendChild(item(
      'profil.html',
      'Mes achats et mes ventes',
      'Suivre une commande et sa remise',
      unseen
    ));
    panel.appendChild(item('profil.html', 'Mon profil', 'Nom, téléphone et abonnement vendeur'));
    panel.appendChild(item('vendeur.html?id=' + encodeURIComponent(user.id), 'Ma fiche publique', 'Ce que voient les autres membres'));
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

  render(null, 0);
  BeniGo.me().then(function (user) {
    if (!user) {
      render(null, 0);
      return;
    }
    render(user, 0);
    BeniGo.orders().then(function (orders) {
      render(user, BeniGo.unseenActivity(orders, user));
    }, function () {});
  }, function () {});
})();
