/* Passage doux d une page a une autre. Au depart vers une autre page du
   site, le contenu s efface pendant 160 ms avant le chargement ; a l arrivee,
   le CSS fait remonter la page (voir main dans theme.css). Les liens d une
   autre origine, les nouveaux onglets et les ancres de la page courante
   gardent leur comportement normal. */
(function (global) {
  var doc = global.document;
  if (!doc || !doc.addEventListener) return;
  if (global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var DELAY = 160;
  var leaving = false;

  function isInternal(link) {
    if (!link || !link.href) return false;
    if (link.getAttribute('target') && link.getAttribute('target') !== '_self') return false;
    if (link.hasAttribute('download')) return false;
    var url;
    try {
      url = new global.URL(link.href, global.location.href);
    } catch (e) {
      return false;
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
    if (url.origin !== global.location.origin) return false;
    /* Meme page : un filtre ou une ancre, rien a recharger. */
    if (url.pathname === global.location.pathname && url.search === global.location.search) return false;
    return true;
  }

  doc.addEventListener('click', function (event) {
    if (leaving || event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    var link = event.target && event.target.closest ? event.target.closest('a[href]') : null;
    if (!isInternal(link)) return;

    leaving = true;
    doc.body.classList.add('leaving');
    var href = link.href;
    global.setTimeout(function () { global.location.href = href; }, DELAY);
  }, false);

  /* Retour arriere depuis le cache du navigateur : la page doit reapparaitre. */
  global.addEventListener('pageshow', function () {
    leaving = false;
    if (doc.body) doc.body.classList.remove('leaving');
  });
})(window);
