import BeniGo from './store.js';

(function () {
  var CATEGORIES = ['Tout', 'Telephones', 'Accessoires', 'SacsChaussures', 'Vetements', 'Vehicules', 'Autres'];

  var grid = document.getElementById('listings');
  var empty = document.getElementById('empty');
  var count = document.getElementById('feedCount');
  var search = document.getElementById('search');
  var catsBar = document.getElementById('catsBar');
  var catsList = document.getElementById('catsList');
  var publishBtn = document.getElementById('publishBtn');
  var emptyPublish = document.getElementById('emptyPublish');
  /* La page d accueil envoie ?categorie=Telephones : la categorie
     correspondante est selectionnee des l ouverture du fil. */
  var demandee = new URLSearchParams(window.location.search).get('categorie');
  var activeCategory = CATEGORIES.indexOf(demandee) !== -1 ? demandee : 'Tout';
  var timer = null;
  var connected = false;

  function markActive() {
    if (!catsList) return;
    Array.prototype.forEach.call(catsList.children, function (button) {
      var on = button.getAttribute('data-cat') === activeCategory;
      button.classList.toggle('on', on);
      button.setAttribute('aria-selected', on ? 'true' : 'false');
    });
  }

  /* La barre de categories et les boutons de publication n apparaissent
     qu une fois la personne connectee. */
  function buildCats() {
    if (!catsList) return;
    catsList.innerHTML = '';
    CATEGORIES.forEach(function (name) {
      var button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('role', 'tab');
      button.setAttribute('data-cat', name);
      button.textContent = BeniGo.categoryLabel(name);
      button.addEventListener('click', function () {
        activeCategory = name;
        markActive();
        render();
      });
      catsList.appendChild(button);
    });
    markActive();
  }

  function applyAccess() {
    if (catsBar) catsBar.hidden = !connected;
    if (publishBtn) publishBtn.hidden = !connected;
    if (emptyPublish) emptyPublish.hidden = !connected;
    if (!connected) activeCategory = 'Tout';
  }

  function render() {
    count.textContent = 'Chargement des annonces.';
    return BeniGo.listings({ q: search.value, category: activeCategory }).then(function (items) {
      grid.innerHTML = '';
      items.forEach(function (listing, index) {
        var card = BeniGo.listingCard(listing);
        card.classList.add('reveal');
        card.style.animationDelay = (index < 12 ? index * 40 : 0) + 'ms';
        grid.appendChild(card);
      });

      empty.hidden = items.length > 0;
      if (!items.length) {
        count.textContent = 'Aucun article ne correspond à votre recherche.';
      } else {
        count.textContent = items.length + (items.length === 1 ? ' article disponible.' : ' articles disponibles.');
      }
    }, function (error) {
      grid.innerHTML = '';
      empty.hidden = false;
      empty.querySelector('strong').textContent = 'Annonces indisponibles.';
      empty.querySelector('.small').textContent = error.message;
      count.textContent = '';
    });
  }

  search.addEventListener('input', function () {
    clearTimeout(timer);
    timer = setTimeout(render, 250);
  });

  BeniGo.me().then(function (user) {
    connected = !!user;
    applyAccess();
    buildCats();
    render();
  }, function () {
    applyAccess();
    buildCats();
    render();
  });
})();
