import BeniGo from './store.js';

(function () {
  var themes = document.getElementById('themes');

  function renderThemes() {
    themes.innerHTML = '';
    var active = BeniGoTheme.get();
    BeniGoTheme.THEMES.forEach(function (name) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'theme-btn' + (name === active ? ' on' : '');
      var swatch = document.createElement('span');
      swatch.className = 'swatch ' + name;
      button.appendChild(swatch);
      var label = document.createElement('span');
      label.textContent = BeniGoTheme.LABELS[name];
      button.appendChild(label);
      button.addEventListener('click', function () {
        BeniGoTheme.set(name);
        renderThemes();
      });
      themes.appendChild(button);
    });
  }
  renderThemes();

  var user = null;

  BeniGo.requireUser('connexion.html').then(function (account) {
    user = account;
    if (!user) return null;

    document.getElementById('userName').textContent = user.name;
    document.getElementById('userAvatar').textContent = BeniGo.initials(user.name);
    document.getElementById('userContact').textContent =
      user.email + ' - ' + user.phone + ' - membre depuis ' + BeniGo.dateLabel(user.createdAt);

    var publicLink = document.getElementById('publicLink');
    publicLink.href = 'vendeur.html?id=' + encodeURIComponent(user.id);

    BeniGo.reviews(user.id).then(function (items) {
      document.getElementById('userRating').textContent =
        'Note reçue : ' + BeniGo.ratingLabel(BeniGo.ratingSummary(items));
    }, function () {});

    renderSubscription(user);

    return Promise.all([BeniGo.myListings(), BeniGo.orders()]);
  }).then(function (results) {
    if (!user || !results) return;
    renderListings(results[0]);
    var orders = results[1];
    renderActivity(orders);
    renderOrders(
      document.getElementById('myPurchases'),
      orders.filter(function (o) { return o.buyerId === user.id; }),
      'buyer',
      'Aucun achat pour le moment.'
    );
    renderOrders(
      document.getElementById('mySales'),
      orders.filter(function (o) { return o.sellerId === user.id; }),
      'seller',
      'Aucune vente pour le moment.'
    );
  }).catch(function (error) {
    var box = document.getElementById('myListings');
    if (box) {
      box.innerHTML = '';
      emptyMessage(box, error.message);
    }
  });

  document.getElementById('logoutBtn').addEventListener('click', function () {
    BeniGo.logout().then(function () {
      window.location.href = 'index.html';
    });
  });

  var deleteAccountBtn = document.getElementById('deleteAccountBtn');
  var deleteAccountForm = document.getElementById('deleteAccountForm');
  var deleteAccountPassword = document.getElementById('deleteAccountPassword');
  var deleteAccountError = document.getElementById('deleteAccountError');
  var deleteAccountBlocked = document.getElementById('deleteAccountBlocked');
  var deleteAccountConfirm = document.getElementById('deleteAccountConfirm');

  /* Une commande encore ouverte est signalee avant le mot de passe : inutile
     de faire saisir un mot de passe pour un envoi qui sera refuse. */
  function ordersInProgress(items) {
    return items.filter(function (order) {
      return order.status === 'commande' || order.status === 'expediee';
    });
  }

  function blockedMessage(orders) {
    var refs = orders.map(function (order) { return order.ref; });
    if (refs.length === 1) {
      return 'La commande ' + refs[0] + ' est encore en cours. Terminez-la ou annulez-la avant de supprimer votre compte.';
    }
    return 'Les commandes ' + refs.join(', ') +
      ' sont encore en cours. Terminez-les ou annulez-les avant de supprimer votre compte.';
  }

  deleteAccountBtn.addEventListener('click', function () {
    if (deleteAccountBtn.disabled) return;
    deleteAccountBtn.disabled = true;
    deleteAccountBlocked.hidden = true;
    BeniGo.orders().then(function (items) {
      var enCours = ordersInProgress(items);
      if (enCours.length) {
        deleteAccountBlocked.textContent = blockedMessage(enCours);
        deleteAccountBlocked.hidden = false;
        return;
      }
      deleteAccountBtn.hidden = true;
      deleteAccountForm.hidden = false;
      deleteAccountPassword.focus();
    }, function (error) {
      deleteAccountBlocked.textContent = error.message;
      deleteAccountBlocked.hidden = false;
    }).then(function () {
      deleteAccountBtn.disabled = false;
    });
  });

  document.getElementById('deleteAccountCancel').addEventListener('click', function () {
    deleteAccountForm.hidden = true;
    deleteAccountPassword.value = '';
    deleteAccountError.hidden = true;
    deleteAccountBtn.hidden = false;
  });

  deleteAccountForm.addEventListener('submit', function (event) {
    event.preventDefault();
    deleteAccountError.hidden = true;
    deleteAccountConfirm.disabled = true;
    BeniGo.deleteAccount(deleteAccountPassword.value).then(function () {
      window.location.replace('index.html');
    }, function (error) {
      deleteAccountConfirm.disabled = false;
      deleteAccountError.textContent = error.message;
      deleteAccountError.hidden = false;
    });
  });

  function renderSubscription(account) {
    var line = document.getElementById('subscriptionLine');
    var expired = document.getElementById('subscriptionExpired');
    var abonnement = BeniGo.subscriptionStatus(account);
    if (abonnement.active) {
      var jours = abonnement.daysLeft;
      line.textContent = "Actif jusqu'au " + BeniGo.dateLabel(abonnement.endAt) + ' (' +
        jours + (jours > 1 ? ' jours restants' : ' jour restant') + ').';
      expired.hidden = true;
      return;
    }
    line.textContent = abonnement.endAt
      ? 'Expiré le ' + BeniGo.dateLabel(abonnement.endAt) + '.'
      : 'Aucun abonnement vendeur enregistré.';
    expired.textContent =
      "La publication de nouvelles annonces est bloquée. Contactez l'équipe BeniGo pour renouveler votre abonnement : akakpovictoire1012@gmail.com.";
    expired.hidden = false;
  }

  function thumb(src, alt) {
    var box = document.createElement('div');
    box.className = 'entry-thumb';
    if (src) {
      var img = document.createElement('img');
      img.src = src;
      img.alt = alt || '';
      box.appendChild(img);
    }
    return box;
  }

  function emptyMessage(container, text, linkHref, linkText) {
    var p = document.createElement('p');
    p.className = 'small muted';
    p.textContent = text;
    container.appendChild(p);
    if (linkHref) {
      var a = document.createElement('a');
      a.className = 'small';
      a.href = linkHref;
      a.textContent = linkText;
      container.appendChild(a);
    }
  }

  /* Activite : chaque etape qui concerne la personne devient une ligne.
     Le compteur de nouveautes se remet a zero une fois la page consultee. */
  function renderActivity(orders) {
    var box = document.getElementById('activityList');
    box.innerHTML = '';
    var items = BeniGo.activityFor(orders, user);
    var unseen = BeniGo.unseenActivity(orders, user);
    var badge = document.getElementById('activityCount');
    if (unseen) {
      badge.textContent = unseen + (unseen > 1 ? ' nouveautés' : ' nouveauté');
      badge.hidden = false;
    }

    if (!items.length) {
      emptyMessage(box, 'Aucune activité pour le moment. Les commandes et les remises apparaîtront ici.');
      BeniGo.markActivitySeen(user);
      return;
    }

    items.slice(0, 12).forEach(function (item) {
      var row = document.createElement('div');
      row.className = 'entry';

      var main = document.createElement('div');
      main.className = 'entry-main';
      var text = document.createElement('div');
      var title = document.createElement('p');
      title.className = 'entry-title';
      title.textContent = item.title;
      var sub = document.createElement('p');
      sub.className = 'entry-sub';
      sub.textContent = item.text + ' - ' + BeniGo.dateLabel(item.at);
      text.appendChild(title);
      text.appendChild(sub);
      main.appendChild(text);

      var actions = document.createElement('div');
      actions.className = 'entry-actions';
      var link = document.createElement('a');
      link.className = 'btn ghost';
      link.href = item.href;
      link.textContent = 'Ouvrir';
      actions.appendChild(link);

      row.appendChild(main);
      row.appendChild(actions);
      box.appendChild(row);
    });

    BeniGo.markActivitySeen(user);
  }

  function renderListings(mine) {
    var box = document.getElementById('myListings');
    box.innerHTML = '';
    if (!mine.length) {
      emptyMessage(box, "Vous n'avez encore rien publié.", 'publier.html', 'Publier ma première annonce');
      return;
    }

    mine.forEach(function (listing) {
      var row = document.createElement('div');
      row.className = 'entry';

      var main = document.createElement('div');
      main.className = 'entry-main';
      main.appendChild(thumb(listing.images && listing.images[0], listing.title));

      var text = document.createElement('div');
      var title = document.createElement('p');
      title.className = 'entry-title';
      title.textContent = listing.title;
      var sub = document.createElement('p');
      sub.className = 'entry-sub';
      var etat = 'en ligne';
      if (listing.status === 'vendue') etat = 'vendu';
      /* Une reservation lue ici porte toujours un acheteur et une date : la
         reservation sans titulaire est lue comme active par le store. */
      if (listing.status === 'reservee') {
        etat = BeniGo.reservationExpired(listing)
          ? 'réservation expirée'
          : 'réservée jusqu\'au ' + BeniGo.dateLabel(BeniGo.reservationUntil(listing));
      }
      sub.textContent = BeniGo.money(listing.price) + ' - ' + etat;
      text.appendChild(title);
      text.appendChild(sub);
      main.appendChild(text);

      var actions = document.createElement('div');
      actions.className = 'entry-actions';

      var see = document.createElement('a');
      see.className = 'btn ghost';
      see.href = 'annonce.html?id=' + encodeURIComponent(listing.id);
      see.textContent = 'Voir';
      actions.appendChild(see);

      /* Reservation qui traine : le vendeur peut reprendre son annonce, et
         le bouton s affiche en clair une fois le delai depasse. */
      if (listing.status === 'reservee') {
        var release = document.createElement('button');
        release.type = 'button';
        release.className = 'btn ghost';
        release.textContent = 'Libérer';
        release.addEventListener('click', function () {
          var question = BeniGo.reservationExpired(listing)
            ? 'La réservation a expiré. Libérer cet article pour le remettre en vente ?'
            : "Libérer cette réservation ? L'article redeviendra visible et achetable.";
          if (!window.confirm(question)) return;
          release.disabled = true;
          BeniGo.releaseListing(listing.id).then(function () {
            row.remove();
          }, function (error) {
            release.disabled = false;
            window.alert(error.message);
          });
        });
        actions.appendChild(release);
      }

      var remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'btn danger';
      remove.textContent = 'Retirer';
      remove.addEventListener('click', function () {
        if (!window.confirm('Retirer cette annonce de la liste ?')) return;
        remove.disabled = true;
        BeniGo.removeListing(listing.id).then(function () {
          row.remove();
        }, function (error) {
          remove.disabled = false;
          window.alert(error.message);
        });
      });
      actions.appendChild(remove);

      row.appendChild(main);
      row.appendChild(actions);
      box.appendChild(row);
    });
  }

  function renderOrders(container, list, role, emptyText) {
    container.innerHTML = '';
    if (!list.length) {
      emptyMessage(container, emptyText);
      return;
    }
    list.forEach(function (order) {
      var row = document.createElement('div');
      row.className = 'entry';

      var main = document.createElement('div');
      main.className = 'entry-main';
      main.appendChild(thumb(order.listingImage, order.listingTitle));

      var text = document.createElement('div');
      var title = document.createElement('p');
      title.className = 'entry-title';
      title.textContent = order.listingTitle;
      var sub = document.createElement('p');
      sub.className = 'entry-sub';
      var other = role === 'buyer'
        ? 'Vendeur : ' + order.sellerName
        : 'Acheteur : ' + order.buyerName;
      sub.textContent = BeniGo.money(order.price) + ' - ' + other + ' - ' +
        (BeniGo.STATUS_LABELS[order.status] || order.status);
      text.appendChild(title);
      text.appendChild(sub);
      main.appendChild(text);

      var actions = document.createElement('div');
      actions.className = 'entry-actions';
      var link = document.createElement('a');
      link.className = 'btn ghost';
      link.href = 'commande.html?ref=' + encodeURIComponent(order.ref);
      link.textContent = 'Suivre';
      actions.appendChild(link);

      row.appendChild(main);
      row.appendChild(actions);
      container.appendChild(row);
    });
  }
})();
