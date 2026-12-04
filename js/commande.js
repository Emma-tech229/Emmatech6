import BeniGo from './store.js';

(function () {
  var params = new URLSearchParams(window.location.search);
  var ref = params.get('ref') || '';
  var errorBox = document.getElementById('error');
  var order = null;
  var user = null;

  BeniGo.requireUser('connexion.html').then(function (account) {
    user = account;
    if (!user) return null;
    return BeniGo.order(ref);
  }).then(function (result) {
    if (!user) return;
    if (!result) {
      errorBox.textContent = 'Commande introuvable. Ouvrez-la depuis votre profil.';
      errorBox.hidden = false;
      return;
    }
    order = result;
    if (order.buyerId !== user.id && order.sellerId !== user.id) {
      errorBox.textContent = 'Cette commande ne vous concerne pas.';
      errorBox.hidden = false;
      return;
    }
    render();
    renderReview();
  }).catch(function (error) {
    errorBox.textContent = error.message;
    errorBox.hidden = false;
  });

  function render() {
    var isBuyer = order.buyerId === user.id;
    var isSeller = order.sellerId === user.id;

    document.getElementById('orderBody').hidden = false;
    document.getElementById('ref').textContent = order.ref;
    document.getElementById('createdAt').textContent = 'Ouverte le ' + BeniGo.dateLabel(order.createdAt);
    document.getElementById('statusBadge').textContent = BeniGo.STATUS_LABELS[order.status] || order.status;

    document.getElementById('itemTitle').textContent = order.listingTitle;
    document.getElementById('sellerName').textContent = order.sellerName;
    document.getElementById('buyerName').textContent = order.buyerName;
    var deliveryMode = 'Le vendeur vous livre';
    if (order.delivery === 'acheteur') deliveryMode = 'Vous envoyez votre livreur';
    if (order.delivery === 'relais') deliveryMode = 'Remise au point relais';
    if (order.delivery === 'vendeur' && order.address) deliveryMode += ' - ' + order.address;
    document.getElementById('deliveryMode').textContent = deliveryMode;
    document.getElementById('amount').textContent = BeniGo.money(order.price);

    /* Le code de remise est la preuve que l acheteur et le vendeur se sont
       bien rencontres : il n est affiche qu a l acheteur. Le vendeur doit le
       recevoir de vive voix et le saisir pour valider la remise. */
    var qrBox = document.getElementById('qr');
    var codeLine = document.getElementById('code');
    var refLine = document.getElementById('handoffRefLine');

    if (isSeller || order.status === 'annulee') {
      qrBox.hidden = true;
      codeLine.hidden = true;
      refLine.hidden = true;
    } else {
      document.getElementById('code').textContent = order.code;
      document.getElementById('qrRef').textContent = order.ref;
      if (window.QRCode) {
        new QRCode(qrBox, {
          text: 'BENIGO|' + order.ref + '|' + order.code,
          width: 168,
          height: 168,
          correctLevel: QRCode.CorrectLevel.M
        });
      } else {
        qrBox.textContent = 'Code QR indisponible';
      }
    }

    document.getElementById('handoffHint').textContent = order.status === 'annulee'
      ? "Commande annulée : aucun code de remise n'est plus valable."
      : isBuyer
        ? "Présentez ce code à la remise et réglez le montant au même moment, en espèces ou par mobile money."
        : "Demandez le code à l'acheteur au moment de la remise, saisissez-le ci-contre, puis validez. Ne remettez pas l'article avant d'avoir encaissé le montant.";

    var steps = [
      { key: 'commande', label: 'Commande enregistrée, article réservé', who: 'acheteur' },
      { key: 'expediee', label: 'Article remis ou expédié', who: 'vendeur' },
      { key: 'terminee', label: 'Article reçu, paiement réglé', who: 'acheteur' }
    ];
    var rank = { commande: 0, expediee: 1, terminee: 2 };
    var currentIndex = rank[order.status] || 0;
    var timeline = document.getElementById('timeline');
    var history = order.history || [];
    timeline.innerHTML = '';

    steps.forEach(function (step, index) {
      var li = document.createElement('li');
      if (index < currentIndex) li.className = 'done';
      if (index === currentIndex) li.className = 'current';

      var label = document.createElement('span');
      label.className = 'label';
      label.textContent = step.label;
      li.appendChild(label);

      var stamp = history.filter(function (h) { return h.status === step.key; })[0];
      var when = document.createElement('span');
      when.className = 'when';
      if (stamp) {
        when.textContent = BeniGo.dateLabel(stamp.at);
      } else {
        when.className = 'when pending';
        when.textContent = index > currentIndex
          ? (step.who === 'vendeur' ? 'En attente du vendeur' : "En attente de l'acheteur")
          : 'En cours';
      }
      li.appendChild(when);
      timeline.appendChild(li);
    });

    /* Une commande annulee ne suit plus les trois etapes : on l affiche
       seule, pour ne pas laisser croire a une remise en cours. */
    if (order.status === 'annulee') {
      timeline.innerHTML = '';
      var stopped = document.createElement('li');
      stopped.className = 'done';
      var stoppedLabel = document.createElement('span');
      stoppedLabel.className = 'label';
      stoppedLabel.textContent = "Commande annulée : l'article a été remis en ligne.";
      stopped.appendChild(stoppedLabel);
      timeline.appendChild(stopped);
    }

    var actions = document.getElementById('actions');
    var message = document.getElementById('actionMessage');
    var codeForm = document.getElementById('codeForm');
    var codeInput = document.getElementById('handoffCode');
    var pending = false;
    actions.innerHTML = '';
    message.hidden = true;
    codeForm.hidden = true;

    function showError(text) {
      message.textContent = text;
      message.className = 'alert error';
      message.hidden = false;
    }

    function act(run, label, confirmText, ghost) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn' + (ghost ? ' ghost' : '');
      button.textContent = label;
      button.addEventListener('click', function () {
        if (confirmText && !window.confirm(confirmText)) return;
        button.disabled = true;
        run().then(function () {
          window.location.reload();
        }, function (error) {
          button.disabled = false;
          showError(error.message);
        });
      });
      actions.appendChild(button);
    }

    /* Vendeur : il saisit le code affiche par l acheteur avant de valider. */
    if (isSeller && order.status === 'commande') {
      codeForm.hidden = false;
      codeInput.value = '';
      pending = true;
      codeForm.onsubmit = function (event) {
        event.preventDefault();
        message.hidden = true;
        var button = codeForm.querySelector('button[type="submit"]');
        button.disabled = true;
        BeniGo.shipOrder(order.ref, codeInput.value).then(function () {
          window.location.reload();
        }, function (error) {
          button.disabled = false;
          showError(error.message);
        });
      };
    }

    if (isBuyer && (order.status === 'commande' || order.status === 'expediee')) {
      pending = true;
      act(
        function () { return BeniGo.confirmReception(order.ref); },
        "J'ai reçu l'article et j'ai payé",
        "Confirmez-vous avoir reçu l'article et réglé le montant à la remise ?"
      );
    }

    /* L acheteur peut encore se retirer tant que le vendeur n a pas marque la
       remise : la commande est annulee et l annonce remise en ligne. */
    if (isBuyer && order.status === 'commande') {
      pending = true;
      act(
        function () { return BeniGo.cancelOrder(order.ref); },
        'Annuler ma commande',
        "Annuler cette commande ? L'article sera remis en vente et le vendeur verra l'annulation.",
        true
      );
    }

    if (order.status === 'annulee') {
      pending = true;
      var canceled = document.createElement('p');
      canceled.className = 'alert';
      canceled.textContent = isBuyer
        ? "Commande annulée. L'article a été remis en ligne."
        : "L'acheteur a annulé la commande. L'article a été remis en ligne.";
      actions.appendChild(canceled);
    }

    if (order.status === 'terminee') {
      pending = true;
      var done = document.createElement('p');
      done.className = 'alert';
      done.textContent = isBuyer
        ? 'Commande terminée. Vous pouvez maintenant noter le vendeur ci-dessous.'
        : "Commande terminée. L'acheteur peut laisser un avis sur votre fiche.";
      actions.appendChild(done);
    }

    if (!pending) {
      var info = document.createElement('p');
      info.className = 'small muted';
      info.textContent = isBuyer
        ? 'Le vendeur prépare la remise. Le bouton de confirmation apparaîtra ici.'
        : "L'acheteur confirmera la réception depuis son compte.";
      actions.appendChild(info);
    }
  }

  /* Avis : un seul par commande, ecrit par l acheteur apres reception. */
  var reviewForm = document.getElementById('reviewForm');
  var reviewError = document.getElementById('reviewError');

  function buildScore() {
    var row = document.getElementById('scoreRow');
    if (row.children.length) return;
    for (var i = 1; i <= 5; i += 1) {
      var label = document.createElement('label');
      label.className = 'score-option';
      var input = document.createElement('input');
      input.type = 'radio';
      input.name = 'score';
      input.value = String(i);
      var text = document.createElement('span');
      text.textContent = String(i);
      label.appendChild(input);
      label.appendChild(text);
      row.appendChild(label);
    }
  }

  function showExisting(review) {
    var box = document.getElementById('reviewExisting');
    box.innerHTML = '';
    box.className = 'alert';
    box.hidden = false;

    var first = document.createElement('p');
    first.className = 'small';
    first.textContent = 'Vous avez noté cette vente ' + review.rating + '/5 le ' +
      BeniGo.dateLabel(review.createdAt) + '.';
    box.appendChild(first);

    if (review.text) {
      var second = document.createElement('p');
      second.className = 'small muted';
      second.textContent = '« ' + review.text + ' »';
      box.appendChild(second);
    }
  }

  function renderReview() {
    if (order.buyerId !== user.id || order.status !== 'terminee') return;
    var card = document.getElementById('reviewCard');
    card.hidden = false;
    reviewForm.hidden = false;

    BeniGo.reviewForOrder(order.ref).then(function (review) {
      if (!review) {
        buildScore();
        return;
      }
      reviewForm.hidden = true;
      showExisting(review);
    }, function () {
      buildScore();
    });
  }

  reviewForm.addEventListener('submit', function (event) {
    event.preventDefault();
    reviewError.hidden = true;
    var picked = reviewForm.querySelector('input[name="score"]:checked');
    if (!picked) {
      reviewError.textContent = 'Choisissez une note de 1 à 5.';
      reviewError.hidden = false;
      return;
    }
    var button = reviewForm.querySelector('button[type="submit"]');
    button.disabled = true;
    BeniGo.addReview({
      orderRef: order.ref,
      rating: Number(picked.value),
      text: document.getElementById('reviewText').value
    }).then(function () {
      window.location.reload();
    }, function (error) {
      button.disabled = false;
      reviewError.textContent = error.message;
      reviewError.hidden = false;
    });
  });
})();
