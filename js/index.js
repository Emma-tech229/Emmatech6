import BeniGo from './store.js';

(function () {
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
  }, function () {
    stat('listings', '0');
    stat('sellers', '0');
  });
})();
