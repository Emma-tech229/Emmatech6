import BeniGo from './store.js';

(function () {
  var latest = document.getElementById('latest');
  var note = document.getElementById('latestNote');
  if (!latest) return;

  function stat(name, value) {
    var node = document.querySelector('[data-stat="' + name + '"]');
    if (node) node.textContent = value;
  }

  BeniGo.listings({}).then(function (items) {
    stat('listings', String(items.length));

    var sellers = {};
    items.forEach(function (item) {
      if (item.sellerId) sellers[item.sellerId] = true;
    });
    stat('sellers', String(Object.keys(sellers).length));

    latest.innerHTML = '';
    var top = items.slice(0, 6);
    top.forEach(function (item, index) {
      var card = BeniGo.listingCard(item);
      card.classList.add('reveal');
      card.style.animationDelay = (index * 60) + 'ms';
      latest.appendChild(card);
    });

    if (top.length) {
      note.hidden = true;
      return;
    }
    note.hidden = false;
    note.textContent = 'Les nouvelles annonces apparaîtront ici dès leur publication.';
  }, function (error) {
    stat('listings', '0');
    stat('sellers', '0');
    note.hidden = false;
    note.textContent = "Les annonces du moment n'ont pas pu être chargées : " + error.message;
  });
})();
