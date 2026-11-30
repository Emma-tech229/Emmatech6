import BeniGo from './store.js';

(function () {
  var id = new URLSearchParams(window.location.search).get('id') || '';
  var errorBox = document.getElementById('sellerError');
  var head = document.getElementById('sellerHead');
  var listingsBox = document.getElementById('sellerListings');
  var listingsNote = document.getElementById('sellerListingsNote');
  var reviewsBox = document.getElementById('sellerReviews');

  function showError(message) {
    errorBox.textContent = message;
    errorBox.hidden = false;
  }

  if (!id) {
    showError("Cette fiche vendeur n'existe pas.");
    return;
  }

  /* Les annonces et les avis sont publics : la fiche s ouvre aussi sans
     compte. Le profil complet (nom, membre depuis, telephone) n est lisible
     que par les membres connectes ; sans compte on retombe sur les annonces. */
  Promise.all([
    BeniGo.sellerListings(id).catch(function () { return []; }),
    BeniGo.reviews(id).catch(function () { return []; }),
    BeniGo.seller(id).catch(function () { return null; })
  ]).then(function (results) {
    var items = results[0];
    var items2 = results[1];
    var profile = results[2];

    var name = (profile && profile.name) ||
      (items[0] && items[0].sellerName) ||
      (items2[0] && items2[0].sellerName) || '';
    if (!name) {
      showError("Ce vendeur n'existe pas ou n'a plus d'annonce en ligne.");
      return;
    }

    head.hidden = false;
    document.title = name + ' - BeniGo';
    document.getElementById('sellerAvatar').textContent = BeniGo.initials(name);
    document.getElementById('sellerName').textContent = name;

    var meta = [];
    if (profile && profile.createdAt) meta.push('Membre depuis ' + BeniGo.dateLabel(profile.createdAt));
    meta.push(items.length + (items.length === 1 ? ' annonce en ligne' : ' annonces en ligne'));
    document.getElementById('sellerMeta').textContent = meta.join(' - ');
    document.getElementById('sellerRating').textContent =
      'Note : ' + BeniGo.ratingLabel(BeniGo.ratingSummary(items2));

    var phone = profile && profile.phone ? String(profile.phone) : '';
    var contact = document.getElementById('sellerPhone');
    if (phone) {
      contact.hidden = false;
      contact.href = 'tel:' + phone.replace(/\s/g, '');
      contact.textContent = 'Appeler le ' + phone;
    }

    renderListings(items);
    renderReviews(items2);
  }).catch(function (error) {
    showError(error.message);
  });

  function renderListings(items) {
    listingsBox.innerHTML = '';
    if (!items.length) {
      listingsNote.hidden = false;
      listingsNote.textContent = "Ce vendeur n'a aucun article en ligne pour le moment.";
      return;
    }
    items.forEach(function (item, index) {
      var card = BeniGo.listingCard(item, { seller: false });
      card.classList.add('reveal');
      card.style.animationDelay = (index < 9 ? index * 50 : 0) + 'ms';
      listingsBox.appendChild(card);
    });
  }

  function renderReviews(items) {
    reviewsBox.innerHTML = '';
    if (!items.length) {
      var none = document.createElement('p');
      none.className = 'small muted';
      none.textContent =
        "Aucun avis pour le moment. Les avis sont publiés par les acheteurs après une remise confirmée.";
      reviewsBox.appendChild(none);
      return;
    }
    items.forEach(function (review) {
      var box = document.createElement('div');
      box.className = 'review';

      var top = document.createElement('div');
      top.className = 'spread';
      var author = document.createElement('strong');
      author.textContent = review.buyerName;
      var score = document.createElement('span');
      score.className = 'badge';
      score.textContent = review.rating + '/5';
      top.appendChild(author);
      top.appendChild(score);

      var body = document.createElement('p');
      body.className = 'small';
      body.textContent = review.text || 'Aucun commentaire laissé.';

      var meta = document.createElement('p');
      meta.className = 'small muted';
      meta.textContent = review.listingTitle + ' - ' + BeniGo.dateLabel(review.createdAt);

      box.appendChild(top);
      box.appendChild(body);
      box.appendChild(meta);
      reviewsBox.appendChild(box);
    });
  }
})();
