import BeniGo from './store.js';
(function () {
  /* Une personne deja connectee va directement aux annonces : elle ne revoit
     pas la page de presentation a chaque ouverture de l application. */
  BeniGo.me().then(function (user) {
    if (user) window.location.replace('annonces.html');
  }, function () {});
})();
