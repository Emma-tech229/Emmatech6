import BeniGo from './store.js';
(function () {
  BeniGo.me().then(function (user) {
    if (!user) return;

    var actions = document.querySelector('.hero-copy .row');
    if (actions) {
      var first = actions.querySelector('.btn:not(.ghost)');
      if (first) {
        first.textContent = 'Publier une annonce';
        first.href = 'publier.html';
      }
    }
  });
})();
