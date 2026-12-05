/* Tests de la couche de donnees de BeniGo (js/store.js).
   La doublure test/mock-firebase.js remplace le SDK Firebase et le reseau est
   simule pour l envoi des photos ; les regles Firestore ne sont pas evaluees
   ici, seules les operations et les controles faits par le client le sont.

   Lancement : node test/store.test.mjs */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const build = path.join(here, '.build');

fs.rmSync(build, { recursive: true, force: true });
fs.cpSync(path.join(root, 'js'), build, { recursive: true });
fs.copyFileSync(path.join(here, 'mock-firebase.js'), path.join(build, 'firebase.js'));
fs.writeFileSync(path.join(build, 'firebase-config.js'), [
  'export const firebaseConfig = {',
  "  apiKey: 'demo',",
  "  authDomain: 'demo.firebaseapp.com',",
  "  projectId: 'demo-benigo',",
  "  storageBucket: 'demo.firebasestorage.app',",
  "  messagingSenderId: '1',",
  "  appId: '1:1:web:1'",
  '};',
  'export function isConfigured() { return true; }'
].join('\n'));
fs.writeFileSync(path.join(build, 'images-config.js'), [
  'export const imageHost = {',
  "  cloudName: 'demo-cloud',",
  "  uploadPreset: 'benigo_test'",
  '};',
  'export function imageHostConfigured() { return true; }'
].join('\n'));

const module = await import(pathToFileURL(path.join(build, 'store.js')).href);
const BeniGo = module.default;
const fb = await import(pathToFileURL(path.join(build, 'firebase.js')).href);

let failures = 0;
function ok(label, condition, detail) {
  if (!condition) failures += 1;
  console.log((condition ? 'ok   ' : 'FAIL ') + label + (condition || !detail ? '' : ' -> ' + detail));
}

async function rejects(label, action, expected) {
  try {
    await action();
    ok(label, false, 'aucune erreur levee');
  } catch (error) {
    ok(label, error.message.includes(expected), error.message);
  }
}

const seller = await BeniGo.signup({ name: 'Awa Dossou', email: 'awa@benigo.bj', phone: '97000001', password: 'secret1' });
ok('inscription vendeur', seller.id && seller.name === 'Awa Dossou');

const buyer = await BeniGo.signup({ name: 'Koffi Jean', email: 'koffi@benigo.bj', phone: '97000002', password: 'secret2' });
ok('inscription acheteur', buyer.email === 'koffi@benigo.bj');

/* Abonnement vendeur : essai gratuit reglable, puis publication bloquee.
   La duree se regle dans js/store.js ; le test verifie seulement qu elle
   reste sous le plafond que les regles Firestore autorisent. */
const jour = 24 * 60 * 60 * 1000;
const duree = BeniGo.SUBSCRIPTION_FREE_DAYS;
ok('duree d essai positive', Number.isInteger(duree) && duree > 0, String(duree));
ok(
  'duree sous le plafond des regles Firestore',
  duree <= BeniGo.SUBSCRIPTION_MAX_DAYS,
  duree + ' jours pour un plafond de ' + BeniGo.SUBSCRIPTION_MAX_DAYS +
    ' : augmentez plafondEssaiMs() dans firestore.rules et SUBSCRIPTION_MAX_DAYS dans js/store.js'
);
const essai = BeniGo.subscriptionStatus(seller);
ok('essai offert a l inscription', essai.active && essai.endAt > Date.now() + (duree - 2) * jour && essai.endAt <= Date.now() + (duree + 1) * jour, String(essai.endAt));
ok('abonnement actif garde la publication', essai.daysLeft >= duree - 2 && essai.daysLeft <= duree + 1, String(essai.daysLeft));
const expire = BeniGo.subscriptionStatus({ createdAt: Date.now() - 200 * jour, abonnementJusquA: Date.now() - jour });
ok('abonnement expire detecte', !expire.active && expire.daysLeft === 0);
ok('date d expiration conservee', expire.endAt > 0);
const ancien = BeniGo.subscriptionStatus({ createdAt: Date.now() - Math.floor(duree / 2) * jour });
ok('profil sans date retombe sur l inscription', ancien.active && ancien.daysLeft <= Math.ceil(duree / 2) + 1, String(ancien.daysLeft));
ok('profil absent sans abonnement', !BeniGo.subscriptionStatus(null).active);

await rejects('doublon email refuse', () => BeniGo.signup({ name: 'Autre', email: 'awa@benigo.bj', phone: '97000009', password: 'secret1' }), 'existe déjà');
await rejects('telephone trop court refuse', () => BeniGo.signup({ name: 'Autre', email: 'x@benigo.bj', phone: '12', password: 'secret1' }), 'téléphone');
await rejects('mot de passe court refuse', () => BeniGo.signup({ name: 'Autre', email: 'y@benigo.bj', phone: '97000008', password: '123' }), 'mot de passe');

ok('profil courant', (await BeniGo.me()).email === 'koffi@benigo.bj');
ok('telephone conserve', (await BeniGo.me()).phone === '97000002');

await rejects(
  'telephone deja utilise refuse',
  () => BeniGo.signup({ name: 'Autre', email: 'z@benigo.bj', phone: '97000002', password: 'secret1' }),
  'numéro de téléphone'
);
ok('inscription refusee laisse deconnecte', (await BeniGo.me()) === null);

await BeniGo.logout();
ok('deconnexion', (await BeniGo.me()) === null);
await rejects('mot de passe incorrect refuse', () => BeniGo.login('awa@benigo.bj', 'nope'), 'incorrect');
const logged = await BeniGo.login('awa@benigo.bj', 'secret1');
ok('connexion email', logged.email === 'awa@benigo.bj');

/* Mot de passe oublie : Firebase envoie lui-meme le lien de reinitialisation.
   Aucun mot de passe n est modifie par la plateforme. */
await BeniGo.resetPassword('awa@benigo.bj');
ok('lien de reinitialisation accepte', true);
await rejects(
  'email inconnu pour la reinitialisation',
  () => BeniGo.resetPassword('inconnu@benigo.bj'),
  'Aucun compte'
);
await rejects(
  'email invalide pour la reinitialisation',
  () => BeniGo.resetPassword('pas-un-email'),
  'invalide'
);

await rejects('titre trop court refuse', () => BeniGo.addListing({ title: 'ab', price: 5000 }), 'titre');
await rejects('prix trop bas refuse', () => BeniGo.addListing({ title: 'Objet valable', price: 10 }), 'prix');
await rejects(
  'publication sans photo refusee',
  () => BeniGo.addListing({ title: 'Objet valable', price: 5000, images: [] }),
  'photo'
);

const listing = await BeniGo.addListing({
  title: 'Samsung A24 128 Go',
  price: 45000,
  category: 'Telephones',
  condition: 'Bon etat',
  place: 'Akpakpa, Cotonou',
  description: 'Vendu avec chargeur',
  images: ['https://storage.test/listings/a/1.jpg']
});
ok('publication annonce', listing.id && listing.sellerName === 'Awa Dossou');

const feed = await BeniGo.listings({ q: 'samsung' });
ok('annonce visible dans le fil', feed.length === 1 && feed[0].price === 45000);
ok('filtre par categorie', (await BeniGo.listings({ category: 'SacsChaussures' })).length === 0);
ok('ancienne categorie encore filtree', (await BeniGo.listings({ category: 'Maison' })).length === 0);
ok('libelle des anciennes categories', BeniGo.categoryLabel('Maison') === 'Accessoires'
  && BeniGo.categoryLabel('Informatique') === 'Sacs et chaussures');
ok('recherche sans resultat', (await BeniGo.listings({ q: 'velo' })).length === 0);
ok('detail annonce', (await BeniGo.listing(listing.id)).title === 'Samsung A24 128 Go');

/* Images : la couche cliente envoie le binaire au service d hebergement
   (Cloudinary, preset non signe) et recupere une URL publique. Le reseau est
   simule : aucun envoi reel n a lieu pendant les tests. */
const vraiFetch = globalThis.fetch;
let envoi = null;
globalThis.fetch = async (url, options) => {
  envoi = { url: String(url), body: options && options.body };
  return {
    ok: true,
    status: 200,
    json: async () => ({ secure_url: 'https://res.cloudinary.test/benigo/photo.jpg' })
  };
};

const url = await BeniGo.uploadImage(new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' }));
ok('upload image', url === 'https://res.cloudinary.test/benigo/photo.jpg', url);
ok(
  'envoi vers le service configure',
  envoi.url === 'https://api.cloudinary.com/v1_1/demo-cloud/image/upload',
  envoi.url
);
ok('preset d envoi transmis', envoi.body.get('upload_preset') === 'benigo_test');
ok('fichier joint a l envoi', envoi.body.get('file') instanceof Blob);

/* Un refus du service doit remonter une erreur claire, sans bloquer la page. */
globalThis.fetch = async () => ({
  ok: false,
  status: 400,
  json: async () => ({ error: { message: 'Upload preset must be whitelisted' } })
});
await rejects(
  'refus du service signale',
  () => BeniGo.uploadImage(new Blob([new Uint8Array([1])], { type: 'image/jpeg' })),
  'vérifiez le cloudName'
);

/* Une coupure reseau doit aussi remonter une erreur, puis l envoi repart. */
globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
await rejects(
  'reseau coupe signale',
  () => BeniGo.uploadImage(new Blob([new Uint8Array([1])], { type: 'image/jpeg' })),
  'réseau'
);
globalThis.fetch = async () => ({
  ok: true,
  status: 200,
  json: async () => ({ secure_url: 'https://res.cloudinary.test/benigo/reprise.jpg' })
});
const reprise = await BeniGo.uploadImage(new Blob([new Uint8Array([1])], { type: 'image/jpeg' }));
ok('envoi retabli apres la panne', reprise === 'https://res.cloudinary.test/benigo/reprise.jpg', reprise);
globalThis.fetch = vraiFetch;

/* Commentaires */
await BeniGo.addComment(listing.id, 'Toujours disponible ?');
await BeniGo.addComment(listing.id, 'Le chargeur est fourni ?');
const comments = await BeniGo.comments(listing.id);
ok('commentaires lus dans l ordre', comments.length === 2 && comments[0].text === 'Toujours disponible ?');
await rejects('commentaire trop court refuse', () => BeniGo.addComment(listing.id, 'a'), 'court');

/* Commande : l acheteur reserve l annonce, le paiement se fait a la remise.
   Aucun fonds ne transite par la plateforme : la commande ne porte donc
   aucune donnee de paiement. */
const sellerId = (await BeniGo.me()).id;
await rejects(
  'commande de sa propre annonce refusee',
  () => BeniGo.createOrder({
    listingId: listing.id,
    delivery: 'vendeur',
    address: 'Rue 12, Fidjrosse, Cotonou'
  }),
  'propre annonce'
);

const acheteur = await BeniGo.login('koffi@benigo.bj', 'secret2');
await rejects(
  'livraison par le vendeur sans adresse refusee',
  () => BeniGo.createOrder({ listingId: listing.id, delivery: 'vendeur' }),
  'adresse'
);
const order = await BeniGo.createOrder({
  listingId: listing.id,
  delivery: 'vendeur',
  address: 'Rue 12, Fidjrosse, Cotonou'
});
ok('commande enregistree', order.ref.startsWith('BG-') && order.status === 'commande');
ok('livraison par le vendeur enregistree', order.delivery === 'vendeur' && order.address.length > 6);
ok('membres de la commande', order.members.length === 2 && order.members[0] === acheteur.id);
ok('code de remise a 6 chiffres', /^\d{6}$/.test(order.code));
ok('aucune donnee de paiement', order.payment === undefined && order.status !== 'sequestre');
ok('annonce reservee', (await BeniGo.listing(listing.id)).status === 'reservee');
await rejects(
  'annonce deja reservee refusee',
  () => BeniGo.createOrder({ listingId: listing.id, delivery: 'acheteur' }),
  'déjà réservé'
);
await rejects('acheteur ne peut pas marquer la remise', () => BeniGo.shipOrder(order.ref, order.code), 'vendeur');

/* Reservation : l annonce porte l acheteur et la date, ce qui permet
   l annulation et l expiration sans tache planifiee. */
const reservee = await BeniGo.listing(listing.id);
ok('reservation identifiee par l acheteur', reservee.reservedBy === acheteur.id, reservee.reservedBy);
ok('reservation datee', reservee.reservedAt > 0, String(reservee.reservedAt));
ok('duree de reservation de sept jours', BeniGo.RESERVATION_DAYS === 7, String(BeniGo.RESERVATION_DAYS));
ok(
  'reservation recente non expiree',
  !BeniGo.reservationExpired({ status: 'reservee', reservedAt: Date.now() })
);
ok(
  'reservation ancienne expiree',
  BeniGo.reservationExpired({
    status: 'reservee',
    reservedAt: Date.now() - (BeniGo.RESERVATION_DAYS + 1) * jour
  })
);
ok(
  'annonce active jamais expiree',
  !BeniGo.reservationExpired({ status: 'active', reservedAt: Date.now() - 30 * jour })
);

/* Annulation par l acheteur : une seconde annonce evite de casser la
   commande principale, qui doit aller jusqu a la vente. */
await BeniGo.login('awa@benigo.bj', 'secret1');
const listing2 = await BeniGo.addListing({
  title: 'Casque Bluetooth JBL',
  price: 12000,
  category: 'Accessoires',
  condition: 'Bon etat',
  place: 'Cadjèhoun, Cotonou',
  description: 'Avec sa boite',
  images: ['https://storage.test/listings/b/1.jpg']
});
await BeniGo.login('koffi@benigo.bj', 'secret2');
const order2 = await BeniGo.createOrder({ listingId: listing2.id, delivery: 'acheteur' });
ok('seconde annonce reservee', (await BeniGo.listing(listing2.id)).reservedBy === acheteur.id);

await BeniGo.login('awa@benigo.bj', 'secret1');
await rejects('vendeur ne peut pas annuler la commande', () => BeniGo.cancelOrder(order2.ref), 'acheteur');
await BeniGo.login('koffi@benigo.bj', 'secret2');
const canceled = await BeniGo.cancelOrder(order2.ref);
ok('annulation par l acheteur', canceled.status === 'annulee', canceled.status);
ok(
  'historique de l annulation',
  canceled.history[canceled.history.length - 1].status === 'annulee'
);
ok('annonce remise en ligne apres annulation', (await BeniGo.listing(listing2.id)).status === 'active');
ok(
  'annonce annulee de nouveau dans le fil',
  (await BeniGo.listings()).some((item) => item.id === listing2.id)
);
await rejects('annulation double refusee', () => BeniGo.cancelOrder(order2.ref), 'déjà annulée');
ok(
  'annulation visible dans l activite du vendeur',
  BeniGo.activityFor([canceled], { id: canceled.sellerId }).some((i) => i.title === 'Commande annulée')
);
ok(
  'annulation absente de l activite de l acheteur',
  !BeniGo.activityFor([canceled], { id: canceled.buyerId }).some((i) => i.title === 'Commande annulée')
);

/* Expiration paresseuse : le delai est porte par reservedAt. La date est
   reculee dans la doublure, comme le ferait le temps reel. */
const order3 = await BeniGo.createOrder({ listingId: listing2.id, delivery: 'acheteur' });
await rejects(
  'liberation refusee avant expiration',
  () => BeniGo.releaseListing(listing2.id),
  'encore'
);
fb.__setDocument('listings/' + listing2.id, {
  reservedAt: Date.now() - (BeniGo.RESERVATION_DAYS + 1) * jour
});
ok('reservation ancienne signalee', BeniGo.reservationExpired(await BeniGo.listing(listing2.id)));
const liberee = await BeniGo.releaseListing(listing2.id);
ok('liberation apres expiration', liberee.status === 'active' && !liberee.reservedBy);
ok('annonce de nouveau achetable', (await BeniGo.listing(listing2.id)).status === 'active');
await BeniGo.cancelOrder(order3.ref);

/* Reservation orpheline : reservee sans acheteur ni date. Faute de titulaire
   elle est lue comme active, reste dans le fil, et la prochaine commande
   reecrit les trois champs dans sa transaction. */
fb.__setDocument('listings/' + listing2.id, {
  status: 'reservee',
  reservedBy: '',
  reservedAt: 0
});
const orpheline = await BeniGo.listing(listing2.id);
ok('reservation orpheline lue comme active', orpheline.status === 'active', orpheline.status);
ok('reservation orpheline sans titulaire', !orpheline.reservedBy && !orpheline.reservedAt);
ok(
  'reservation orpheline visible dans le fil',
  (await BeniGo.listings()).some((item) => item.id === listing2.id)
);
const repriseOrpheline = await BeniGo.createOrder({ listingId: listing2.id, delivery: 'acheteur' });
const repriseLue = await BeniGo.listing(listing2.id);
ok(
  'reservation orpheline reprise par une commande',
  repriseLue.status === 'reservee' && repriseLue.reservedBy === acheteur.id,
  repriseLue.status
);
ok('reservation orpheline datee apres la reprise', repriseLue.reservedAt > 0);
await BeniGo.cancelOrder(repriseOrpheline.ref);
ok('annonce liberee apres la reprise', (await BeniGo.listing(listing2.id)).status === 'active');
await rejects(
  'annonce non reservee non liberable',
  () => BeniGo.releaseListing(listing2.id),
  "n'est pas réservée"
);

const buyerOrders = await BeniGo.orders();
ok(
  'achat visible cote acheteur',
  buyerOrders.some((item) => item.ref === order.ref && item.buyerName === 'Koffi Jean')
);

await BeniGo.login('awa@benigo.bj', 'secret1');
const sellerOrders = await BeniGo.orders();
ok(
  'vente visible cote vendeur',
  sellerOrders.some((item) => item.ref === order.ref && item.sellerName === 'Awa Dossou')
);
await rejects('vendeur ne peut pas confirmer', () => BeniGo.confirmReception(order.ref), 'acheteur');

/* La remise exige le code affiche par l acheteur : le vendeur doit le saisir. */
await rejects('remise sans code refusee', () => BeniGo.shipOrder(order.ref), 'code de remise');
await rejects(
  'code errone refuse',
  () => BeniGo.shipOrder(order.ref, order.code === '000000' ? '111111' : '000000'),
  'ne correspond pas'
);
const shipped = await BeniGo.shipOrder(order.ref, order.code);
ok('vendeur declare la remise avec le code', shipped.status === 'expediee');
await rejects('remise deux fois refusee', () => BeniGo.shipOrder(order.ref, order.code), 'plus être expédiée');

await BeniGo.login('koffi@benigo.bj', 'secret2');
await rejects(
  'avis refuse avant reception',
  () => BeniGo.addReview({ orderRef: order.ref, rating: 5 }),
  'réception'
);
await rejects(
  'annulation impossible apres la remise',
  () => BeniGo.cancelOrder(order.ref),
  'déjà remis'
);
const done = await BeniGo.confirmReception(order.ref);
ok('acheteur confirme la remise', done.status === 'terminee');
ok('annonce vendue apres reception', (await BeniGo.listing(listing.id)).status === 'vendue');
ok('historique de la commande', done.history.length === 3, JSON.stringify(done.history));
await rejects('double confirmation refusee', () => BeniGo.confirmReception(order.ref), 'déjà confirmée');

/* Avis : un seul par commande terminee, ecrit par l acheteur. */
await rejects('note hors bornes refusee', () => BeniGo.addReview({ orderRef: order.ref, rating: 6 }), 'note');
const avis = await BeniGo.addReview({
  orderRef: order.ref,
  rating: 5,
  text: 'Article conforme, vendeur ponctuel.'
});
ok('avis enregistre', avis.sellerId === sellerId && avis.rating === 5 && avis.buyerId === acheteur.id);
ok(
  'avis lu par commande',
  (await BeniGo.reviewForOrder(order.ref)).text === 'Article conforme, vendeur ponctuel.'
);
const avisVendeur = await BeniGo.reviews(sellerId);
ok('avis visible sur la fiche vendeur', avisVendeur.length === 1 && avisVendeur[0].buyerName === 'Koffi Jean');
ok('note moyenne calculee', BeniGo.ratingLabel(BeniGo.ratingSummary(avisVendeur)) === '5/5 (1 avis)');
await rejects('second avis refuse', () => BeniGo.addReview({ orderRef: order.ref, rating: 4 }), 'déjà noté');

/* Un tiers ne doit pas acceder a la commande. */
await BeniGo.logout();
await BeniGo.signup({ name: 'Intrus Test', email: 'intrus@benigo.bj', phone: '97000003', password: 'secret3' });
await rejects('commande fermee aux tiers', () => BeniGo.order(order.ref), 'ne vous concerne pas');
ok('liste des commandes du tiers vide', (await BeniGo.orders()).length === 0);

/* Retrait d annonce */
await BeniGo.login('koffi@benigo.bj', 'secret2');
await rejects('retrait interdit a l acheteur', () => BeniGo.removeListing(listing.id), 'appartient');
await BeniGo.login('awa@benigo.bj', 'secret1');
await BeniGo.removeListing(listing.id);
ok(
  'annonce retiree du fil',
  (await BeniGo.listings()).every((item) => item.id !== listing.id)
);
ok('annonce retiree inaccessible', (await BeniGo.listing(listing.id)) === null);
ok(
  'mes annonces masquent les annonces retirees',
  (await BeniGo.myListings()).every((item) => item.id !== listing.id)
);

/* Activite du compte : le vendeur voit la commande recue, l acheteur la
   remise. Les avis et le compte courant ne portent que ces deux personnes. */
const activiteVendeur = BeniGo.activityFor([done], { id: sellerId });
ok(
  'activite vendeur : commande recue',
  activiteVendeur.length === 2 && activiteVendeur.some((i) => i.title === 'Nouvelle commande'),
  JSON.stringify(activiteVendeur.map((i) => i.title))
);
const activiteAcheteur = BeniGo.activityFor([done], { id: acheteur.id });
ok(
  'activite acheteur : article remis',
  activiteAcheteur.length === 2 && activiteAcheteur.some((i) => i.title === 'Article remis ou expédié'),
  JSON.stringify(activiteAcheteur.map((i) => i.title))
);
ok('activite vide sans compte', BeniGo.activityFor([done], null).length === 0);

/* Commande encore ouverte : la suppression est refusee, sinon l autre partie
   garderait une commande qu elle ne peut plus faire avancer. */
await BeniGo.login('koffi@benigo.bj', 'secret2');
const commandeOuverte = await BeniGo.createOrder({ listingId: listing2.id, delivery: 'acheteur' });
await rejects(
  'suppression bloquee par une commande en cours',
  () => BeniGo.deleteAccount('secret2'),
  'commande est encore en cours'
);
ok('compte conserve tant que la commande est ouverte', (await BeniGo.me()) !== null);
await BeniGo.cancelOrder(commandeOuverte.ref);

/* Suppression du compte par la personne elle-meme : le profil et les
   annonces partent avec le compte, les commandes deja passees restent. */
await BeniGo.login('awa@benigo.bj', 'secret1');
await rejects(
  'suppression refusee avec un mauvais mot de passe',
  () => BeniGo.deleteAccount('faux'),
  'Mot de passe incorrect'
);
ok('compte intact apres refus', (await BeniGo.me()) !== null);
await BeniGo.deleteAccount('secret1');
ok('compte supprime et deconnecte', (await BeniGo.me()) === null);
ok('annonces supprimees avec le compte', (await BeniGo.listing(listing2.id)) === null);
await rejects(
  'compte supprime non reconnectable',
  () => BeniGo.login('awa@benigo.bj', 'secret1'),
  'incorrect'
);
await BeniGo.login('koffi@benigo.bj', 'secret2');
ok(
  'commandes conservees apres suppression du vendeur',
  (await BeniGo.orders()).some((item) => item.ref === order.ref)
);

/* Presentation */
ok('montant formate', BeniGo.money(45000) === '45 000 FCFA');
ok('initiales du compte', BeniGo.initials('Awa Dossou') === 'AD');
ok('date formatee', /\d{2}/.test(BeniGo.dateLabel(Date.now())));
ok('echappement html', BeniGo.escapeHtml('<b>"x"</b>') === '&lt;b&gt;&quot;x&quot;&lt;/b&gt;');

fs.rmSync(build, { recursive: true, force: true });

console.log(failures ? failures + ' test(s) en echec' : 'tous les tests passent');
process.exit(failures ? 1 : 0);
