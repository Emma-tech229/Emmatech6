import BeniGo from './store.js';

(function () {
  var params = new URLSearchParams(window.location.search);
  var listingId = params.get('id') || '';
  var errorBox = document.getElementById('error');
  var orderBtn = document.getElementById('orderBtn');
  var form = document.getElementById('orderForm');
  var user = null;
  var listing = null;

  function fail(message) {
    errorBox.textContent = message;
    errorBox.hidden = false;
  }

  BeniGo.requireUser('connexion.html').then(function (account) {
    user = account;
    if (!user) return null;
    return BeniGo.listing(listingId);
  }).then(function (result) {
    if (!user) return;
    if (!result) {
      fail('Annonce introuvable. Retournez à la liste des annonces.');
      return;
    }
    listing = result;
    if (listing.sellerId === user.id) {
      fail('Vous ne pouvez pas commander votre propre annonce.');
      return;
    }
    if (listing.status !== 'active') {
      fail('Cet article est déjà réservé par un autre acheteur.');
      return;
    }
    render();
  }).catch(function (error) {
    fail(error.message);
  });

  function render() {
    document.getElementById('checkoutGrid').hidden = false;
    document.getElementById('summaryTitle').textContent = listing.title;
    document.getElementById('summarySeller').textContent = 'Vendeur : ' + listing.sellerName;
    document.getElementById('linePrice').textContent = BeniGo.money(listing.price);
    document.getElementById('total').textContent = BeniGo.money(listing.price);

    var thumb = document.getElementById('thumb');
    if (listing.images && listing.images[0]) {
      var img = document.createElement('img');
      img.src = listing.images[0];
      img.alt = listing.title;
      thumb.appendChild(img);
    }

    var addressField = document.getElementById('addressField');
    var pickupNote = document.getElementById('pickupNote');
    var lineHandoff = document.getElementById('lineHandoff');
    document.getElementById('phone').value = user.phone || '';
    pickupNote.textContent = "L'article se récupère chez le vendeur : " +
      (listing.place || "adresse indiquée dans l'annonce") +
      ". Prévenez le vendeur avant l'enlèvement.";

    function syncDelivery() {
      var mode = document.querySelector('input[name="delivery"]:checked').value;
      var sellerDelivers = mode === 'vendeur';
      addressField.hidden = !sellerDelivers;
      pickupNote.hidden = sellerDelivers;
      lineHandoff.textContent = sellerDelivers
        ? 'Le vendeur vous livre'
        : 'Vous envoyez votre livreur';
    }

    Array.prototype.forEach.call(document.querySelectorAll('input[name="delivery"]'), function (radio) {
      radio.addEventListener('change', syncDelivery);
    });
    syncDelivery();
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (!listing) return;
    errorBox.hidden = true;

    var delivery = document.querySelector('input[name="delivery"]:checked').value;
    var address = document.getElementById('address').value;

    if (delivery === 'vendeur' && address.trim().length < 6) {
      fail("Indiquez l'adresse où le vendeur doit livrer.");
      return;
    }

    orderBtn.disabled = true;
    orderBtn.textContent = 'Enregistrement...';

    BeniGo.createOrder({
      listingId: listing.id,
      delivery: delivery,
      address: delivery === 'vendeur' ? address : '',
      phone: document.getElementById('phone').value || user.phone || ''
    }).then(function (data) {
      window.location.href = 'commande.html?ref=' + encodeURIComponent(data.ref);
    }).catch(function (error) {
      orderBtn.disabled = false;
      orderBtn.textContent = 'Enregistrer ma commande';
      fail(error.message);
    });
  });
})();
