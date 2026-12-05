/* BeniGo - acces aux donnees partagees.
   - Firebase Auth : comptes email/mot de passe
   - Cloud Firestore : annonces, commentaires, commandes
   - Cloudinary : photos des annonces (voir js/images-config.js)
   Le navigateur ne garde que la session Firebase de l'appareil. */

import {
  initializeApp,
  getAuth,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  updateProfile,
  deleteUser,
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  runTransaction
} from './firebase.js';
import { firebaseConfig, isConfigured } from './firebase-config.js';
import { imageHost, imageHostConfigured } from './images-config.js';

export const STATUS_LABELS = {
  commande: 'Commande enregistrée, paiement à la remise',
  expediee: 'Article remis ou expédié',
  terminee: 'Article reçu, paiement réglé',
  annulee: 'Commande annulée, article remis en ligne'
};

/* Les valeurs enregistrees en base restent sans accent (Telephones,
   Bon etat, ...) pour ne pas casser les annonces deja publiees : ces
   tables ne servent qu a l affichage. */
export const CATEGORY_LABELS = {
  Tout: 'Tout',
  Telephones: 'Téléphones',
  Accessoires: 'Accessoires',
  SacsChaussures: 'Sacs et chaussures',
  Vetements: 'Vêtements',
  Vehicules: 'Véhicules',
  Autres: 'Autres',
  /* Anciennes categories enregistrees avant le changement : leurs annonces
     restent affichees sous le nouveau libelle. */
  Maison: 'Accessoires',
  Informatique: 'Sacs et chaussures'
};

/* Une annonce enregistree avec l ancienne valeur reste trouvee par le filtre
   de la nouvelle categorie : aucune annonce ne disparait du fil. */
const LEGACY_CATEGORIES = {
  Accessoires: ['Accessoires', 'Maison'],
  SacsChaussures: ['SacsChaussures', 'Informatique']
};

export const CONDITION_LABELS = {
  Neuf: 'Neuf',
  'Comme neuf': 'Comme neuf',
  'Bon etat': 'Bon état',
  Usage: 'Usagé'
};

export function categoryLabel(value) {
  return CATEGORY_LABELS[value] || value || 'Autres';
}

export function conditionLabel(value) {
  return CONDITION_LABELS[value] || value || 'Bon état';
}

/* Abonnement vendeur : essai gratuit a l inscription, puis abonnement payant.
   La duree de l essai se regle ICI et nulle part ailleurs : les regles
   Firestore ne fixent qu un plafond de securite, SUBSCRIPTION_MAX_DAYS, qui
   doit rester egal a plafondEssaiMs() dans firestore.rules. Toute duree sous
   ce plafond (plus courte ou plus longue) ne demande donc aucune modification
   des regles ; le test local signale tout depassement.
   La date de fin est portee par le profil (abonnementJusquA, en millisecondes)
   et controlee par les regles a chaque publication. Les profils crees avant
   l abonnement retombent sur leur date d inscription. */
export const SUBSCRIPTION_FREE_DAYS = 60;
export const SUBSCRIPTION_MAX_DAYS = 366;
const DAY_MS = 24 * 60 * 60 * 1000;

export function subscriptionEnd(profile) {
  if (!profile) return 0;
  const declared = Number(profile.abonnementJusquA) || 0;
  if (declared) return declared;
  const created = Number(profile.createdAt) || 0;
  return created ? created + SUBSCRIPTION_FREE_DAYS * DAY_MS : 0;
}

export function subscriptionStatus(profile) {
  const endAt = subscriptionEnd(profile);
  const left = endAt ? Math.ceil((endAt - Date.now()) / DAY_MS) : 0;
  return { active: endAt > Date.now(), endAt: endAt, daysLeft: left > 0 ? left : 0 };
}

const CONFIG_ERROR = 'Firebase n\'est pas configuré : renseignez js/firebase-config.js avec les clés de votre projet.';

export function money(value) {
  const n = Math.round(Number(value) || 0);
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' FCFA';
}

export function dateLabel(value) {
  try {
    const date = typeof value === 'number' ? new Date(value) : new Date(String(value));
    return date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch (e) {
    return '';
  }
}

export function escapeHtml(text) {
  return String(text == null ? '' : text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* --- elements d interface partages --- */

export function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  const first = parts[0].charAt(0);
  const last = parts.length > 1 ? parts[parts.length - 1].charAt(0) : '';
  return (first + last).toUpperCase();
}

export function ratingLabel(summary) {
  if (!summary || !summary.count) return 'Aucun avis';
  const average = String(summary.average).replace('.', ',');
  return average + '/5 (' + summary.count + ' avis)';
}

/* Tonalite de la carte selon la categorie : chaque famille d objets a sa
   couleur de cadre, definie dans css/annonces.css. Les anciennes valeurs
   pointent vers la meme tonalite que leur nouveau nom. */
const CATEGORY_TONES = {
  Telephones: 'telephones',
  Accessoires: 'accessoires',
  Maison: 'accessoires',
  SacsChaussures: 'sacs',
  Informatique: 'sacs',
  Vetements: 'vetements',
  Vehicules: 'vehicules',
  Autres: 'autres'
};

export function categoryTone(value) {
  return CATEGORY_TONES[value] || 'autres';
}

/* Carte commune au fil d annonces, a l accueil et a la fiche vendeur :
   vignette, titre, prix et deux reperes. Un seul rendu pour tout le site. */
export function listingCard(listing, options) {
  const showSeller = !options || options.seller !== false;
  const article = document.createElement('article');
  article.className = 'listing';
  article.setAttribute('data-cat', categoryTone(listing.category));

  const link = document.createElement('a');
  link.href = 'annonce.html?id=' + encodeURIComponent(listing.id);

  const thumb = document.createElement('div');
  thumb.className = 'listing-thumb';
  if (listing.images && listing.images[0]) {
    const img = document.createElement('img');
    img.src = listing.images[0];
    img.alt = listing.title;
    img.loading = 'lazy';
    thumb.appendChild(img);
  } else {
    thumb.textContent = 'Sans photo';
  }

  const body = document.createElement('div');
  body.className = 'listing-body';

  const title = document.createElement('div');
  title.className = 'listing-title';
  title.textContent = listing.title;

  const price = document.createElement('div');
  price.className = 'listing-price';
  price.textContent = money(listing.price);

  const meta = document.createElement('div');
  meta.className = 'listing-meta';
  const place = document.createElement('span');
  place.textContent = listing.place || 'Bénin';
  meta.appendChild(place);
  if (showSeller) {
    const seller = document.createElement('span');
    seller.textContent = listing.sellerName;
    meta.appendChild(seller);
  }

  body.appendChild(title);
  body.appendChild(price);
  body.appendChild(meta);
  link.appendChild(thumb);
  link.appendChild(body);
  article.appendChild(link);
  return article;
}

function normalizePhone(phone) {
  return String(phone || '').replace(/[^0-9]/g, '').replace(/^229/, '');
}

function authErrorMessage(error) {
  const code = error && error.code;
  if (code === 'auth/email-already-in-use') return 'Un compte existe déjà avec cet email.';
  if (code === 'auth/invalid-email') return 'Adresse email invalide.';
  if (code === 'auth/weak-password') return 'Le mot de passe doit faire au moins 6 caractères.';
  if (code === 'auth/user-not-found' || code === 'auth/invalid-credential') {
    return 'Email ou mot de passe incorrect.';
  }
  if (code === 'auth/wrong-password') return 'Mot de passe incorrect.';
  if (code === 'auth/too-many-requests') return 'Trop de tentatives. Réessayez dans quelques minutes.';
  if (code === 'auth/network-request-failed') return 'Réseau indisponible. Vérifiez votre connexion.';
  if (code === 'permission-denied' || code === 'storage/unauthorized') {
    return 'Action refusée par les règles de sécurité Firebase.';
  }
  return (error && error.message) || 'Erreur inattendue.';
}

function sortByDate(items, field, direction) {
  return items.sort((a, b) => {
    const first = a[field] || 0;
    const second = b[field] || 0;
    return direction === 'asc' ? first - second : second - first;
  });
}

/* --- initialisation --- */

let app = null;
let auth = null;
let db = null;
let authUser = null;
let profile = null;
const authReady = new Promise((resolve) => {
  if (!isConfigured()) {
    resolve(null);
    return;
  }
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
  onAuthStateChanged(auth, (user) => {
    authUser = user;
    if (user && profile && profile.id !== user.uid) profile = null;
    resolve(user);
  });
});

function assertConfigured() {
  if (!isConfigured() || !db) throw new Error(CONFIG_ERROR);
}

function listingFromDoc(snapshot) {
  const data = snapshot.data();
  const reservedBy = data.reservedBy || '';
  const reservedAt = data.reservedAt || 0;
  /* Une annonce n est reservee que si elle porte un titulaire : une
     reservation sans acheteur ni date (document ancien, ecriture hors
     transaction) est lue comme disponible. La prochaine commande reecrit les
     trois champs dans sa transaction, sans tache planifiee ni serveur. */
  const status = data.status === 'reservee' && !reservedBy && !reservedAt
    ? 'active'
    : (data.status || 'active');
  return {
    id: snapshot.id,
    title: data.title,
    description: data.description || '',
    price: data.price,
    category: data.category || 'Autres',
    condition: data.condition || 'Bon etat',
    place: data.place || '',
    images: data.images || [],
    status: status,
    /* Reservation en cours : qui l a posee et quand. Ces deux champs servent
       a autoriser l acheteur a annuler ou liberer, et au delai d expiration. */
    reservedBy: reservedBy,
    reservedAt: reservedAt,
    createdAt: data.createdAt || 0,
    sellerId: data.sellerId,
    sellerName: data.sellerName || 'Vendeur'
  };
}

function orderFromDoc(snapshot) {
  const data = snapshot.data();
  return {
    ref: snapshot.id,
    listingId: data.listingId,
    listingTitle: data.listingTitle,
    listingImage: data.listingImage || '',
    buyerId: data.buyerId,
    buyerName: data.buyerName || 'Acheteur',
    sellerId: data.sellerId,
    sellerName: data.sellerName || 'Vendeur',
    price: data.price,
    delivery: data.delivery,
    address: data.address || '',
    phone: data.phone || '',
    code: data.code,
    status: data.status,
    history: data.history || [],
    createdAt: data.createdAt || 0,
    updatedAt: data.updatedAt || 0
  };
}

async function loadProfile(user) {
  if (!user) return null;
  if (profile && profile.id === user.uid) return profile;
  const snapshot = await getDoc(doc(db, 'users', user.uid));
  if (!snapshot.exists()) {
    profile = {
      id: user.uid,
      name: (user.displayName || user.email || 'Membre').split('@')[0],
      email: user.email || '',
      phone: '',
      createdAt: 0,
      abonnementJusquA: 0
    };
    return profile;
  }
  const data = snapshot.data();
  profile = {
    id: user.uid,
    name: data.name || user.displayName || 'Membre',
    email: data.email || user.email || '',
    phone: data.phone || '',
    createdAt: data.createdAt || 0,
    abonnementJusquA: data.abonnementJusquA || 0
  };
  return profile;
}

/* --- comptes --- */

export async function signup(data) {
  assertConfigured();
  const name = String(data.name || '').trim();
  const email = String(data.email || '').trim().toLowerCase();
  const phone = normalizePhone(data.phone);
  const password = String(data.password || '');

  if (name.length < 2) throw new Error('Le nom est obligatoire.');
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) throw new Error('Adresse email invalide.');
  if (phone.length < 8) throw new Error('Numéro de téléphone invalide (8 chiffres).');
  if (password.length < 6) throw new Error('Le mot de passe doit faire au moins 6 caractères.');

  let credential;
  try {
    credential = await createUserWithEmailAndPassword(auth, email, password);
  } catch (error) {
    throw new Error(authErrorMessage(error));
  }

  const user = credential.user;

  /* Les regles Firestore n ouvrent la lecture de users qu aux membres connectes :
     le controle du numero de telephone se fait donc juste apres la creation du
     compte. Si le numero est deja pris, le compte tout juste cree est supprime
     pour ne pas laisser un doublon ni une session ouverte. */
  let phoneTaken = false;
  try {
    const taken = await getDocs(query(collection(db, 'users'), where('phone', '==', phone)));
    phoneTaken = !taken.empty;
  } catch (error) {
    phoneTaken = false;
  }

  if (phoneTaken) {
    await deleteUser(user).catch(function () {});
    authUser = null;
    profile = null;
    throw new Error('Un compte existe déjà avec ce numéro de téléphone.');
  }
  const now = Date.now();
  const record = {
    name: name,
    email: email,
    phone: phone,
    createdAt: now,
    abonnementJusquA: now + SUBSCRIPTION_FREE_DAYS * DAY_MS
  };
  try {
    await updateProfile(user, { displayName: name });
    await setDoc(doc(db, 'users', user.uid), record);
  } catch (error) {
    throw new Error(authErrorMessage(error));
  }

  authUser = user;
  profile = { id: user.uid, ...record };
  return profile;
}

export async function login(email, password) {
  assertConfigured();
  try {
    const credential = await signInWithEmailAndPassword(auth, String(email || '').trim(), String(password || ''));
    authUser = credential.user;
    profile = null;
    return await loadProfile(credential.user);
  } catch (error) {
    throw new Error(authErrorMessage(error));
  }
}

/* Mot de passe oublie : Firebase envoie lui-meme le lien de reinitialisation
   a l adresse indiquee. Aucun mot de passe ne transite par nos pages. */
export async function resetPassword(email) {
  assertConfigured();
  const address = String(email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(address)) {
    throw new Error('Adresse email invalide.');
  }
  try {
    await sendPasswordResetEmail(auth, address);
  } catch (error) {
    const code = error && error.code;
    if (code === 'auth/user-not-found') {
      throw new Error('Aucun compte ne correspond à cet email.');
    }
    throw new Error(authErrorMessage(error));
  }
}

export async function logout() {
  if (!auth) return;
  await signOut(auth);
  authUser = null;
  profile = null;
}

/* Suppression du compte demandee par la personne elle-meme. Firebase exige
   une authentification recente : le mot de passe est donc verifie a nouveau
   avant toute ecriture. Une commande encore ouverte bloque la suppression,
   car l autre partie ne pourrait plus la terminer. Les annonces et le profil
   partent avec le compte ; les commandes et les avis deja enregistres
   restent en place et portent le nom des deux parties. */
export async function deleteAccount(password) {
  assertConfigured();
  await authReady;
  const user = authUser;
  if (!user) throw new Error('Connectez-vous.');
  const secret = String(password || '');
  if (!secret) throw new Error('Saisissez votre mot de passe.');

  try {
    await signInWithEmailAndPassword(auth, user.email, secret);

    const related = await getDocs(
      query(collection(db, 'orders'), where('members', 'array-contains', user.uid))
    );
    const ouvertes = related.docs.filter(function (item) {
      const statut = item.data().status;
      return statut === 'commande' || statut === 'expediee';
    });
    if (ouvertes.length) {
      throw new Error('Une commande est encore en cours. Terminez-la ou annulez-la avant de supprimer votre compte.');
    }

    const owned = await getDocs(
      query(collection(db, 'listings'), where('sellerId', '==', user.uid))
    );
    for (const item of owned.docs) {
      await deleteDoc(item.ref);
    }
    await deleteDoc(doc(db, 'users', user.uid));
    await deleteUser(user);
  } catch (error) {
    throw new Error(authErrorMessage(error));
  }

  authUser = null;
  profile = null;
}

export async function me() {
  assertConfigured();
  await authReady;
  if (!authUser) return null;
  return loadProfile(authUser);
}

export async function requireUser(redirect) {
  const user = await me().catch(() => null);
  if (!user) {
    window.location.replace(redirect || 'connexion.html');
    return null;
  }
  return user;
}

export function currentUser() {
  return profile;
}

/* --- annonces --- */

export async function listings(filters) {
  assertConfigured();
  /* Une reservation orpheline reste stockee en reservee : la requete la
     ramene pour que listingFromDoc la lise comme active, puis le filtre ne
     garde que les annonces disponibles. */
  const snapshot = await getDocs(
    query(collection(db, 'listings'), where('status', 'in', ['active', 'reservee']))
  );
  let items = snapshot.docs.map(listingFromDoc).filter((item) => item.status === 'active');
  const q = String((filters && filters.q) || '').trim().toLowerCase();
  const category = filters && filters.category;
  if (category && category !== 'Tout') {
    const accepted = LEGACY_CATEGORIES[category] || [category];
    items = items.filter((item) => accepted.indexOf(item.category) !== -1);
  }
  if (q) {
    items = items.filter((item) =>
      (item.title + ' ' + item.description + ' ' + item.category).toLowerCase().includes(q));
  }
  return sortByDate(items, 'createdAt', 'desc');
}

export async function listing(id) {
  assertConfigured();
  const snapshot = await getDoc(doc(db, 'listings', id));
  if (!snapshot.exists()) return null;
  const item = listingFromDoc(snapshot);
  if (item.status === 'retiree') return null;
  return item;
}

export async function myListings() {
  assertConfigured();
  const user = await me();
  if (!user) return [];
  const snapshot = await getDocs(query(collection(db, 'listings'), where('sellerId', '==', user.id)));
  const items = snapshot.docs.map(listingFromDoc).filter((item) => item.status !== 'retiree');
  return sortByDate(items, 'createdAt', 'desc');
}

export async function addListing(data) {
  assertConfigured();
  const user = await me();
  if (!user) throw new Error('Connectez-vous pour publier une annonce.');

  const abonnement = subscriptionStatus(user);
  if (!abonnement.active) {
    const fin = abonnement.endAt ? ' le ' + dateLabel(abonnement.endAt) : '';
    throw new Error(
      'Votre abonnement vendeur a expiré' + fin +
      '. Renouvelez-le depuis votre profil pour publier une annonce.'
    );
  }

  const title = String(data.title || '').trim();
  const price = Math.round(Number(data.price));
  if (title.length < 4) throw new Error('Le titre doit contenir au moins 4 caractères.');
  if (!Number.isFinite(price) || price < 100) throw new Error('Indiquez un prix valable (minimum 100 FCFA).');

  /* Une annonce sans photo n est pas publiee, ni ici ni dans les regles. */
  const images = (data.images || []).slice(0, 4);
  if (!images.length) throw new Error('Ajoutez au moins une photo avant de publier.');

  const record = {
    sellerId: user.id,
    sellerName: user.name,
    title: title,
    description: String(data.description || '').trim(),
    price: price,
    category: data.category || 'Autres',
    condition: data.condition || 'Bon etat',
    place: String(data.place || '').trim(),
    images: images,
    status: 'active',
    createdAt: Date.now()
  };
  const created = await addDoc(collection(db, 'listings'), record);
  return { id: created.id, ...record };
}

export async function removeListing(id) {
  assertConfigured();
  const user = await me();
  if (!user) throw new Error('Connectez-vous.');
  const snapshot = await getDoc(doc(db, 'listings', id));
  if (!snapshot.exists()) throw new Error('Annonce introuvable.');
  if (snapshot.data().sellerId !== user.id) throw new Error('Cette annonce ne vous appartient pas.');
  await updateDoc(doc(db, 'listings', id), { status: 'retiree' });
}

/* Photos : envoi non signe vers Cloudinary. L envoi est borne dans le temps :
   si le service ne repond pas (reseau faible, preset refuse), la page recoit
   une erreur au lieu de rester bloquee sur "Envoi des photos". */
const PHOTO_TIMEOUT_MS = 30000;
const PHOTO_UPLOAD_URL = 'https://api.cloudinary.com/v1_1/';
const PHOTO_NOT_CONFIGURED =
  'L\'envoi des photos n\'est pas encore configuré : renseignez cloudName et uploadPreset dans js/images-config.js.';
const PHOTO_UNAVAILABLE =
  'L\'envoi des photos ne répond pas : le réseau est peut-être trop faible, ou le service est indisponible.';

function withTimeout(promise, ms, message) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms);
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (error) => { clearTimeout(timer); reject(error); }
    );
  });
}

function photoErrorMessage(status) {
  if (status === 400 || status === 401 || status === 403) {
    return 'Envoi de photo refusé : vérifiez le cloudName et le preset non signé dans js/images-config.js.';
  }
  if (status === 413) return 'Cette photo est trop lourde pour le service d\'hébergement.';
  if (status === 429) return 'Trop de photos envoyées en peu de temps. Réessayez dans une minute.';
  if (status >= 500) return 'Le service d\'hébergement des photos est momentanément indisponible.';
  return PHOTO_UNAVAILABLE;
}

export async function uploadImage(blob) {
  assertConfigured();
  if (!imageHostConfigured()) throw new Error(PHOTO_NOT_CONFIGURED);
  const user = await me();
  if (!user) throw new Error('Connectez-vous pour envoyer une photo.');

  const body = new FormData();
  body.append('file', blob, 'annonce-' + Date.now() + '.jpg');
  body.append('upload_preset', imageHost.uploadPreset);

  const transfer = fetch(
    PHOTO_UPLOAD_URL + encodeURIComponent(imageHost.cloudName) + '/image/upload',
    { method: 'POST', body: body }
  ).then(
    async (response) => {
      let payload = null;
      try { payload = await response.json(); } catch (error) { payload = null; }
      if (!response.ok || !payload || !payload.secure_url) {
        throw new Error(photoErrorMessage(response.status));
      }
      return payload.secure_url;
    },
    () => { throw new Error(PHOTO_UNAVAILABLE); }
  );

  return withTimeout(transfer, PHOTO_TIMEOUT_MS, PHOTO_UNAVAILABLE);
}

/* --- commentaires --- */

export async function comments(listingId) {
  assertConfigured();
  const snapshot = await getDocs(collection(db, 'listings', listingId, 'comments'));
  const items = snapshot.docs.map((item) => {
    const data = item.data();
    return {
      id: item.id,
      name: data.name || 'Membre',
      text: data.text || '',
      createdAt: data.createdAt || 0
    };
  });
  return sortByDate(items, 'createdAt', 'asc');
}

export async function addComment(listingId, text) {
  assertConfigured();
  const user = await me();
  if (!user) throw new Error('Connectez-vous pour commenter.');
  const body = String(text || '').trim();
  if (body.length < 2) throw new Error('Votre commentaire est trop court.');
  const record = {
    userId: user.id,
    name: user.name,
    text: body,
    createdAt: Date.now()
  };
  const created = await addDoc(collection(db, 'listings', listingId, 'comments'), record);
  return { id: created.id, ...record };
}

/* --- commandes ---
   BeniGo ne detient jamais l argent des achats : la commande reserve l annonce
   et fixe le mode de remise, puis le paiement se fait en especes ou par mobile
   money au moment de la remise, directement au vendeur.
   La plateforme ne fournit aucun livreur : delivery vaut 'vendeur' (le vendeur
   livre ou envoie son propre livreur) ou 'acheteur' (l acheteur envoie le sien
   recuperer l article chez le vendeur). */

function orderRef() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let ref = '';
  for (let i = 0; i < 6; i += 1) ref += alphabet[Math.floor(Math.random() * alphabet.length)];
  return 'BG-' + ref;
}

function handoffCode() {
  let code = '';
  for (let i = 0; i < 6; i += 1) code += String(Math.floor(Math.random() * 10));
  return code;
}

/* Une reservation qui ne se conclut pas libere l annonce apres ce delai. Le
   delai est porte par l annonce (reservedAt) : l expiration est paresseuse,
   sans tache planifiee ni serveur. L acheteur peut annuler tant que la remise
   n est pas marquee et le vendeur peut liberer lui-meme une reservation. */
export const RESERVATION_DAYS = 7;
const RESERVATION_MS = RESERVATION_DAYS * 24 * 60 * 60 * 1000;

export function reservationUntil(listing) {
  const at = Number(listing && listing.reservedAt) || 0;
  return at ? at + RESERVATION_MS : 0;
}

export function reservationExpired(listing, now) {
  if (!listing || listing.status !== 'reservee') return false;
  const until = reservationUntil(listing);
  return until > 0 && (now || Date.now()) >= until;
}

/* Cree la commande et reserve l annonce dans une seule transaction. */
export async function createOrder(data) {
  assertConfigured();
  const user = await me();
  if (!user) throw new Error('Connectez-vous pour commander.');

  const listingId = String((data && data.listingId) || '');
  const delivery = data && data.delivery === 'acheteur' ? 'acheteur' : 'vendeur';
  const address = delivery === 'vendeur' ? String((data && data.address) || '').trim() : '';
  const phone = String((data && data.phone) || user.phone || '');

  const target = doc(db, 'listings', listingId);
  return runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(target);
    if (!snapshot.exists()) throw new Error('Annonce introuvable.');
    const item = listingFromDoc(snapshot);
    if (item.sellerId === user.id) throw new Error('Vous ne pouvez pas commander votre propre annonce.');
    if (item.status !== 'active') throw new Error('Cet article est déjà réservé par un autre acheteur.');
    if (delivery === 'vendeur' && address.length < 6) {
      throw new Error('Indiquez l\'adresse où le vendeur doit livrer.');
    }

    const now = Date.now();
    const ref = orderRef();
    const record = {
      listingId: item.id,
      listingTitle: item.title,
      listingImage: (item.images && item.images[0]) || '',
      buyerId: user.id,
      buyerName: user.name,
      sellerId: item.sellerId,
      sellerName: item.sellerName,
      price: item.price,
      delivery: delivery,
      address: address,
      phone: phone,
      code: handoffCode(),
      status: 'commande',
      members: [user.id, item.sellerId],
      history: [{ status: 'commande', at: now }],
      createdAt: now,
      updatedAt: now
    };
    transaction.set(doc(db, 'orders', ref), record);
    transaction.update(target, { status: 'reservee', reservedBy: user.id, reservedAt: now });
    return { ref: ref, ...record };
  });
}

export async function order(ref) {
  assertConfigured();
  const user = await me();
  if (!user) throw new Error('Connectez-vous.');
  const snapshot = await getDoc(doc(db, 'orders', ref));
  if (!snapshot.exists()) return null;
  const data = orderFromDoc(snapshot);
  if (data.buyerId !== user.id && data.sellerId !== user.id) {
    throw new Error('Cette commande ne vous concerne pas.');
  }
  return data;
}

export async function orders() {
  assertConfigured();
  const user = await me();
  if (!user) return [];
  const snapshot = await getDocs(query(collection(db, 'orders'), where('members', 'array-contains', user.id)));
  return sortByDate(snapshot.docs.map(orderFromDoc), 'createdAt', 'desc');
}

async function transition(ref, next, code) {
  assertConfigured();
  const user = await me();
  if (!user) throw new Error('Connectez-vous.');
  const target = doc(db, 'orders', ref);

  return runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(target);
    if (!snapshot.exists()) throw new Error('Commande introuvable.');
    const data = orderFromDoc(snapshot);

    if (next === 'expediee') {
      if (data.sellerId !== user.id) throw new Error('Seul le vendeur peut marquer la remise.');
      if (data.status !== 'commande') throw new Error('Cette commande ne peut plus être expédiée.');
      /* Le code affiche par l acheteur doit etre saisi par le vendeur avant
         de valider la remise : sans la rencontre, il n a pas le code. */
      const given = String(code || '').replace(/\D/g, '');
      if (!given) throw new Error("Demandez le code de remise à l'acheteur, puis saisissez-le.");
      if (given !== data.code) {
        throw new Error('Ce code ne correspond pas à la commande. Vérifiez avec l\'acheteur avant de valider.');
      }
    } else {
      if (data.buyerId !== user.id) throw new Error('Seul l\'acheteur peut confirmer la réception.');
      if (data.status === 'terminee') throw new Error('Réception déjà confirmée.');
      if (data.status !== 'commande' && data.status !== 'expediee') {
        throw new Error('Cette commande ne peut plus être confirmée.');
      }
    }

    /* Toutes les lectures de la transaction passent avant les ecritures :
       l annonce est lue ici pour etre passee a vendue juste apres. */
    let listingRef = null;
    let listingItem = null;
    if (next === 'terminee' && data.listingId) {
      listingRef = doc(db, 'listings', data.listingId);
      const listingSnap = await transaction.get(listingRef);
      if (listingSnap.exists()) listingItem = listingFromDoc(listingSnap);
    }

    const now = Date.now();
    const history = (data.history || []).concat([{ status: next, at: now }]);
    transaction.update(target, { status: next, history: history, updatedAt: now });
    /* Vente conclue : l annonce ne reste plus indefiniment reservee. */
    if (listingItem && listingItem.status === 'reservee' && listingItem.reservedBy === data.buyerId) {
      transaction.update(listingRef, { status: 'vendue' });
    }
    return { ...data, status: next, history: history };
  });
}

export function shipOrder(ref, code) {
  return transition(ref, 'expediee', code);
}

export function confirmReception(ref) {
  return transition(ref, 'terminee');
}

/* Annulation par l acheteur : possible tant que le vendeur n a pas marque la
   remise. La commande garde une trace et l annonce redevient disponible. */
export async function cancelOrder(ref) {
  assertConfigured();
  const user = await me();
  if (!user) throw new Error('Connectez-vous.');
  const target = doc(db, 'orders', String(ref || ''));

  return runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(target);
    if (!snapshot.exists()) throw new Error('Commande introuvable.');
    const data = orderFromDoc(snapshot);
    if (data.buyerId !== user.id) {
      throw new Error("Seul l'acheteur peut annuler cette commande.");
    }
    if (data.status === 'annulee') throw new Error('Cette commande est déjà annulée.');
    if (data.status !== 'commande') {
      throw new Error(
        "L'article est déjà remis : l'annulation n'est plus possible. Contactez le vendeur et l'équipe BeniGo."
      );
    }

    const listingRef = doc(db, 'listings', data.listingId);
    const listingSnap = await transaction.get(listingRef);
    const item = listingSnap.exists() ? listingFromDoc(listingSnap) : null;

    const now = Date.now();
    const history = (data.history || []).concat([{ status: 'annulee', at: now }]);
    transaction.update(target, { status: 'annulee', history: history, updatedAt: now });
    if (item && item.status === 'reservee' && item.reservedBy === user.id) {
      transaction.update(listingRef, { status: 'active', reservedBy: '', reservedAt: 0 });
    }
    return { ...data, status: 'annulee', history: history };
  });
}

/* Liberation d une reservation : le vendeur peut toujours la reprendre, et
   l acheteur apres le delai d expiration (RESERVATION_DAYS). L annonce
   redevient achetable pour tout le monde. */
export async function releaseListing(listingId) {
  assertConfigured();
  const user = await me();
  if (!user) throw new Error('Connectez-vous.');
  const target = doc(db, 'listings', String(listingId || ''));

  return runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(target);
    if (!snapshot.exists()) throw new Error('Annonce introuvable.');
    const item = listingFromDoc(snapshot);
    if (item.status !== 'reservee') throw new Error("Cette annonce n'est pas réservée.");

    const isSeller = item.sellerId === user.id;
    const isBuyer = Boolean(item.reservedBy) && item.reservedBy === user.id;
    if (!isSeller && !isBuyer) {
      throw new Error('Cette réservation ne vous concerne pas.');
    }
    if (!isSeller && !reservationExpired(item)) {
      throw new Error(
        'La réservation court encore : elle peut être libérée à partir du ' +
        dateLabel(reservationUntil(item)) + ', ou annulée depuis le suivi de la commande.'
      );
    }

    transaction.update(target, { status: 'active', reservedBy: '', reservedAt: 0 });
    return { ...item, status: 'active', reservedBy: '', reservedAt: 0 };
  });
}

/* --- avis des acheteurs ---
   Un avis par commande, ecrit par l acheteur une fois la reception confirmee.
   L identifiant du document est la reference de commande : la regle Firestore
   interdit toute modification, donc un avis ne peut pas etre reecrit. */

function reviewFromDoc(snapshot) {
  const data = snapshot.data();
  return {
    id: snapshot.id,
    orderRef: data.orderRef || snapshot.id,
    sellerId: data.sellerId,
    sellerName: data.sellerName || 'Vendeur',
    buyerId: data.buyerId,
    buyerName: data.buyerName || 'Acheteur',
    listingTitle: data.listingTitle || '',
    rating: Number(data.rating) || 0,
    text: data.text || '',
    createdAt: data.createdAt || 0
  };
}

export async function addReview(data) {
  assertConfigured();
  const user = await me();
  if (!user) throw new Error('Connectez-vous pour laisser un avis.');

  const ref = String((data && data.orderRef) || '').trim();
  const rating = Math.round(Number(data && data.rating));
  const text = String((data && data.text) || '').trim();
  if (!ref) throw new Error('Commande introuvable.');
  if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
    throw new Error('Choisissez une note de 1 à 5.');
  }
  if (text.length > 400) throw new Error('Votre avis est trop long (400 caractères maximum).');

  const snapshot = await getDoc(doc(db, 'orders', ref));
  if (!snapshot.exists()) throw new Error('Commande introuvable.');
  const target = orderFromDoc(snapshot);
  if (target.buyerId !== user.id) throw new Error("Seul l'acheteur peut noter cette vente.");
  if (target.status !== 'terminee') {
    throw new Error("Confirmez d'abord la réception de l'article.");
  }

  const already = await getDoc(doc(db, 'reviews', ref));
  if (already.exists()) throw new Error('Vous avez déjà noté cette commande.');

  const record = {
    orderRef: ref,
    sellerId: target.sellerId,
    sellerName: target.sellerName,
    buyerId: user.id,
    buyerName: user.name,
    listingTitle: target.listingTitle,
    rating: rating,
    text: text,
    createdAt: Date.now()
  };
  await setDoc(doc(db, 'reviews', ref), record);
  return { id: ref, ...record };
}

export async function reviewForOrder(ref) {
  assertConfigured();
  if (!ref) return null;
  const snapshot = await getDoc(doc(db, 'reviews', ref));
  if (!snapshot.exists()) return null;
  return reviewFromDoc(snapshot);
}

export async function reviews(sellerId) {
  assertConfigured();
  if (!sellerId) return [];
  const snapshot = await getDocs(query(collection(db, 'reviews'), where('sellerId', '==', sellerId)));
  return sortByDate(snapshot.docs.map(reviewFromDoc), 'createdAt', 'desc');
}

export function ratingSummary(items) {
  const list = items || [];
  if (!list.length) return { count: 0, average: 0 };
  const total = list.reduce((sum, item) => sum + (Number(item.rating) || 0), 0);
  return { count: list.length, average: Math.round((total / list.length) * 10) / 10 };
}

/* --- fiche publique d un vendeur --- */

export async function seller(id) {
  assertConfigured();
  if (!id) return null;
  const snapshot = await getDoc(doc(db, 'users', id));
  if (!snapshot.exists()) return null;
  const data = snapshot.data();
  return {
    id: id,
    name: data.name || 'Vendeur',
    phone: data.phone || '',
    createdAt: data.createdAt || 0
  };
}

export async function sellerListings(id) {
  assertConfigured();
  if (!id) return [];
  const snapshot = await getDocs(query(collection(db, 'listings'), where('sellerId', '==', id)));
  const items = snapshot.docs.map(listingFromDoc).filter((item) => item.status !== 'retiree');
  return sortByDate(items, 'createdAt', 'desc');
}

/* --- activite du compte (notifications dans l application) ---
   Chaque etape de commande devient une ligne d activite pour la personne
   concernee. La date de derniere consultation est gardee sur l appareil :
   sans serveur, c est la seule facon de compter les nouveautes. */

const ACTIVITY_KEY = 'benigo.activity.';

export function activityFor(orders, user) {
  if (!user) return [];
  const items = [];
  (orders || []).forEach(function (order) {
    (order.history || []).forEach(function (entry) {
      if (entry.status === 'commande' && order.sellerId === user.id) {
        items.push({
          key: order.ref + '-commande',
          at: entry.at || order.createdAt,
          title: 'Nouvelle commande',
          text: order.buyerName + ' a commandé « ' + order.listingTitle + ' ».',
          href: 'commande.html?ref=' + encodeURIComponent(order.ref)
        });
      }
      /* L acheteur s est retire : le vendeur doit le savoir sans ouvrir
         chaque commande, puisque l annonce est remise en ligne dans la foulee. */
      if (entry.status === 'annulee' && order.sellerId === user.id) {
        items.push({
          key: order.ref + '-annulee',
          at: entry.at || order.updatedAt,
          title: 'Commande annulée',
          text: order.buyerName + ' a annulé « ' + order.listingTitle + ' ». L\'article a été remis en ligne.',
          href: 'commande.html?ref=' + encodeURIComponent(order.ref)
        });
      }
      if (entry.status === 'expediee' && order.buyerId === user.id) {
        items.push({
          key: order.ref + '-expediee',
          at: entry.at,
          title: 'Article remis ou expédié',
          text: order.sellerName + ' a marqué « ' + order.listingTitle + ' » comme remis. Vérifiez l\'article avant de payer.',
          href: 'commande.html?ref=' + encodeURIComponent(order.ref)
        });
      }
      if (entry.status === 'terminee') {
        items.push({
          key: order.ref + '-terminee',
          at: entry.at,
          title: 'Remise terminée',
          text: order.listingTitle + (order.buyerId === user.id
            ? ' : vous pouvez maintenant noter le vendeur.'
            : ' : ' + order.buyerName + ' a confirmé la réception et le paiement.'),
          href: 'commande.html?ref=' + encodeURIComponent(order.ref)
        });
      }
    });
  });
  return items.sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
}

export function lastSeenActivity(userId) {
  try {
    return Number(window.localStorage.getItem(ACTIVITY_KEY + userId)) || 0;
  } catch (e) {
    return 0;
  }
}

export function unseenActivity(orders, user) {
  if (!user) return 0;
  const last = lastSeenActivity(user.id);
  return activityFor(orders, user).filter(function (item) { return (item.at || 0) > last; }).length;
}

export function markActivitySeen(user) {
  if (!user) return;
  try {
    window.localStorage.setItem(ACTIVITY_KEY + user.id, String(Date.now()));
  } catch (e) {}
}

/* --- bandeau de configuration --- */

function configurationBanner() {
  if (isConfigured() || typeof document === 'undefined') return;
  const box = document.createElement('div');
  box.setAttribute('style', [
    'position:relative', 'z-index:60', 'background:#b03a2e', 'color:#fff',
    'padding:10px 16px', 'font:14px/1.4 system-ui,sans-serif', 'text-align:center'
  ].join(';'));
  box.textContent =
    'Firebase n\'est pas encore configuré : renseignez js/firebase-config.js puis rechargez la page.';
  document.body.insertBefore(box, document.body.firstChild);
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', configurationBanner);
  } else {
    configurationBanner();
  }
}

const BeniGo = {
  STATUS_LABELS,
  CATEGORY_LABELS,
  CONDITION_LABELS,
  categoryLabel,
  conditionLabel,
  SUBSCRIPTION_FREE_DAYS,
  SUBSCRIPTION_MAX_DAYS,
  subscriptionEnd,
  subscriptionStatus,
  signup,
  login,
  resetPassword,
  logout,
  deleteAccount,
  me,
  currentUser,
  requireUser,
  listings,
  listing,
  myListings,
  addListing,
  removeListing,
  uploadImage,
  comments,
  addComment,
  createOrder,
  order,
  orders,
  shipOrder,
  confirmReception,
  cancelOrder,
  releaseListing,
  reservationUntil,
  reservationExpired,
  RESERVATION_DAYS,
  money,
  dateLabel,
  escapeHtml,
  initials,
  ratingLabel,
  listingCard,
  addReview,
  reviewForOrder,
  reviews,
  ratingSummary,
  seller,
  sellerListings,
  activityFor,
  unseenActivity,
  markActivitySeen
};

if (typeof window !== 'undefined') window.BeniGo = BeniGo;

export default BeniGo;
