import BeniGo from './store.js';
(function () {
  /* La liste des categories ne doit apparaitre qu une fois connecte, comme
     les actions de vente. */
  BeniGo.me().then(function (user) {
    if (!user) return;

    var cats = document.getElementById('catsBar');
    if (cats) cats.hidden = false;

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
