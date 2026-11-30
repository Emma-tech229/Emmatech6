# BeniGo

Application de revente d'objets d'occasion entre particuliers au Benin.
La commande reserve l'article et fixe le mode de remise ; le paiement se fait
**a la remise**, en especes ou par mobile money, directement au vendeur. BeniGo
ne detient jamais l'argent des achats.

La plateforme **ne fournit aucun livreur**. C'est le vendeur qui livre, ou qui
envoie son propre livreur, ou l'acheteur qui envoie le sien recuperer l'article
chez le vendeur. BeniGo sert a reserver l'article, tracer la remise avec un code
et laisser une trace aux deux parties.

Pages en HTML/CSS/JS separes, sans framework ni build. Le backend partage est
**Firebase** : Firebase Authentication pour les comptes, Cloud Firestore pour
les annonces, commentaires et commandes, **Cloudinary** pour les photos des
annonces. Aucune fonction serveur n'est necessaire : le site est entierement
statique.

## Pourquoi pas de paiement en ligne

Encaisser l'argent d'un acheteur pour le reverser ensuite a un vendeur, c'est
detenir des fonds pour le compte de tiers. Cette activite est reservee aux
etablissements agrees par la BCEAO (monnaie electronique et services de
paiement). Un sequestre maison, ou pire un portefeuille rechargeable, expose a
une mise en demeure, a la fermeture du compte marchand par le prestataire, et
au penal en cas de non-reversement (abus de confiance). Le paiement a la remise
supprime le probleme a la racine : l'argent ne transite jamais par la
plateforme.

Pour aller plus loin plus tard, la seule voie propre est de deleguer
l'encaissement a un prestataire agree (comptes marketplace avec sous-comptes,
apres immatriculation RCCM + IFU), ou d'ouvrir un compte sequestre bancaire ou
notarial. Aucune de ces deux options ne demande de detenir les fonds soi-meme.

## Configuration Firebase (une seule fois)

1. Sur https://console.firebase.google.com, creez un projet, puis ajoutez une
   application Web. Copiez l'objet de configuration affiche dans
   [js/firebase-config.js](js/firebase-config.js).
2. **Authentication** > Sign-in method : activez **Email/Password**.
3. **Firestore Database** : creez la base, puis collez le contenu de
   [firestore.rules](firestore.rules) dans l'onglet **Regles** et publiez.
4. **Photos (Cloudinary)** : le compte et le preset non signe
   `benigo_annonces` sont deja crees, et le site envoie les photos directement
   depuis le navigateur (Firebase Storage n'est pas utilise). Le *cloud name*
   et le preset sont dans [js/images-config.js](js/images-config.js). Le compte
   a ete reclame : il est permanent et les photos s'affichent depuis n'importe
   quelle connexion. Pour repartir d'un compte personnel :
   https://cloudinary.com (gratuit, sans carte), **Settings > Upload > Upload
   presets > Add upload preset** en **Signing mode : Unsigned**, puis recopiez
   le *Cloud name* et le nom du preset dans `js/images-config.js`.

Tant que `js/firebase-config.js` n'est pas rempli, un bandeau rouge s'affiche en
haut des pages et les actions sont refusees avec un message explicite.

## Verifier la configuration

Une seule commande, sans rien installer, controle la configuration, la
connexion a Firestore, au Storage et l'etat des fournisseurs :

```
node test/verifier-firebase.mjs
```

Le script lit `js/firebase-config.js` et `js/images-config.js`, telecharge les
modules du SDK, verifie la cle API, lit la collection `listings` (lecture
publique) et controle la configuration de l'hebergement des photos. Pour
controler aussi les regles Firestore avec un compte de test :

```
BENIGO_EMAIL=vous@exemple.bj BENIGO_PASSWORD=votre-mot-de-passe node test/verifier-firebase.mjs
```

Avec ce compte, le script lit `users/{uid}`. Ajoutez `BENIGO_VERIFY_PHOTO=1`
pour tester un vrai envoi de photo vers Cloudinary (une petite image de
verification reste alors dans la media library). Chaque ligne s'affiche `ok`,
`note`, `saute` ou `ECHEC` avec la correction a faire, et la commande renvoie le
code de sortie 1 des qu'une verification echoue.

## Lancer en local

Un simple serveur statique suffit (les modules JavaScript ne fonctionnent pas
en `file://`) :

```
python3 -m http.server 3000
```

Puis ouvrez `http://localhost:3000`.

## Deploiement sur Vercel

Importez le depot, framework « Other », aucune commande de build, dossier de
sortie vide : le contenu est publie tel quel. Aucune variable d'environnement
n'est necessaire. Ajoutez votre domaine dans **Authentication > Settings >
Authorized domains** pour que la connexion fonctionne sur l'adresse de
production.

## Pages

| Page | Role |
| --- | --- |
| `index.html` | Accueil : chiffres du site, dernieres annonces, categories, parcours en 3 etapes |
| `inscription.html` | Creation de compte |
| `connexion.html` | Connexion email et mot de passe |
| `annonces.html` | Fil des annonces, recherche et categories |
| `annonce.html?id=...` | Detail d'un article, galerie, commentaires, lien vers la fiche vendeur |
| `vendeur.html?id=...` | Fiche publique d'un vendeur : annonces en ligne et avis recus |
| `publier.html` | Depot d'une annonce avec photos |
| `commander.html?id=...` | Commande et choix de la remise (vendeur ou livreur de l'acheteur), sans paiement |
| `commande.html?ref=...` | Suivi, code de remise verifie par le vendeur, avis de l'acheteur |
| `profil.html` | Compte, activite, theme, annonces, achats et ventes |

`js/store.js` est la couche de donnees (seul fichier qui parle a Firebase),
`js/firebase.js` regroupe les imports du SDK, `js/theme.js` gere les palettes.

## Donnees

- `users/{uid}` : nom, email, telephone, date d'inscription et date de fin
  d'abonnement (`abonnementJusquA`).
- `listings/{id}` : vendeur, titre, description, prix, categorie, etat, lieu,
  photos (URLs Storage, au moins une et quatre au maximum : une annonce sans
  photo est refusee par le client et par les regles), statut (`active`,
  `reservee`, `retiree`).
- `listings/{id}/comments/{id}` : auteur, texte, date.
- `orders/{ref}` : acheteur, vendeur, prix, mode de remise, code de remise,
  statut, historique. Aucune donnee de paiement n'est stockee : la plateforme
  n'encaisse rien. La reference `BG-XXXXXX` sert d'identifiant de document.
- `reviews/{ref}` : avis d'un acheteur sur une commande terminee (note de 1 a
  5, commentaire de 400 caracteres au maximum). L'identifiant est celui de la
  commande : un seul avis par vente, jamais modifiable, lecture publique pour
  alimenter la fiche vendeur.

La commande est creee par l'acheteur dans une transaction : elle verifie que
l'annonce est encore `active`, ecrit la commande avec le statut `commande` puis
passe l'annonce a `reservee`. Les regles Firestore limitent la suite du
parcours : seul le vendeur passe la commande a `expediee` (article remis ou
confie a un livreur), seul l'acheteur la passe a `terminee` (article recu et
paiement regle), et seuls l'acheteur et le vendeur peuvent lire la commande.
Le mode de remise est porte par `delivery` : `vendeur` (le vendeur livre ou
envoie son livreur) ou `acheteur` (l'acheteur envoie son propre livreur).

## Code de remise et avis

Le code a 6 chiffres n'est affiche qu'a l'acheteur, avec son QR code. Le vendeur
ne le voit pas : il doit le recevoir de vive voix au moment de la remise et le
saisir dans `commande.html` pour passer la commande a `expediee`. Sans le code,
la remise ne peut donc pas etre validee a distance. Le code est une preuve de
rencontre, pas un moyen de paiement : l'argent reste regle en main propre.

Une fois la reception confirmee, l'acheteur note la vente (1 a 5 et un
commentaire facultatif). L'avis est ecrit dans `reviews/{ref}`, s'affiche sur
`vendeur.html?id=...` et sur la fiche de l'annonce. Chaque utilisateur a donc
une fiche publique de vendeur, avec ses annonces et sa note moyenne.

## Abonnement vendeur

Chaque compte recoit une **periode d'essai gratuite** a l'inscription :
`signup()` ecrit `abonnementJusquA` (date de fin en millisecondes) dans
`users/{uid}`, calculee a partir de `SUBSCRIPTION_FREE_DAYS`. La date apparait
dans `profil.html`.

La duree se regle a un seul endroit : `SUBSCRIPTION_FREE_DAYS` dans
`js/store.js` (60 jours par defaut). Les regles Firestore ne fixent qu'un
plafond de securite, `plafondEssaiMs()` (366 jours) : toute duree inferieure ne
demande donc aucune modification des regles. Le test local echoue si
`SUBSCRIPTION_FREE_DAYS` depasse `SUBSCRIPTION_MAX_DAYS`, qui doit valoir la
meme valeur que `plafondEssaiMs()`.

Publier une annonce demande un abonnement actif :

- cote client, `addListing()` et `publier.html` refusent la publication et
  affichent la date d'expiration ;
- cote base, la regle `listings.create` exige `abonnementActif(uid)` ; un membre
  ne peut pas modifier sa propre date d'abonnement, seul le proprietaire du
  projet la prolonge depuis la console Firebase.

Apres expiration, les annonces deja en ligne, les commandes et les achats
restent utilisables ; seules les nouvelles publications sont bloquees. Un
profil cree avant cette fonction retombe sur l'essai a compter de sa date
d'inscription. Les pages ne citent pas de duree en clair : elles parlent d'une
periode d'essai gratuite, pour rester justes si la duree change.

## Tests

```
node test/store.test.mjs
```

Les tests executent `js/store.js` contre une doublure en memoire du SDK Firebase
([test/mock-firebase.js](test/mock-firebase.js)) : comptes, annonces,
commentaires, images, commande, reservation, parcours de remise (code verifie),
avis, activite du compte et droits d'acces. L'envoi de photo est simule (aucun
appel reseau). Les regles Firestore
ne sont pas evaluees par ces tests :
c'est le role de `test/verifier-firebase.mjs`, qui interroge le vrai projet une
fois configure.

## Limites connues

- **Connexion par telephone non disponible** : Firebase Authentication gere
  l'email et le mot de passe. La connexion par SMS demande l'offre payante
  Firebase Phone Auth. Le numero reste un champ de contact du profil.
- **Pas de protection financiere** : BeniGo ne garantit pas le paiement, il
  organise la rencontre et trace la remise. Un acheteur qui paie sans verifier
  l'article n'a aucun recours financier aupres de la plateforme ; un vendeur
  qui remet sans encaisser non plus. C'est le prix de l'absence de detention de
  fonds.
- **Reservation sans engagement** : une annonce passee a `reservee` reste
  bloquee tant que le vendeur ne la repasse pas a `active`. Il n'existe pas
  encore de delai automatique d'expiration.
- **Renouvellement manuel de l'abonnement** : il n'y a pas encore de paiement
  en ligne. La prolongation se fait dans la console Firebase en changeant
  `abonnementJusquA` (millisecondes) dans `users/{uid}`.
- **Notifications dans l'application seulement** : un site statique ne peut pas
  envoyer de notification systeme (push). Les nouveautes (commande recue,
  article remis, remise confirmee) apparaissent dans la section « Activite » du
  profil et dans un compteur du menu, calcule a partir de l'historique des
  commandes. Un vrai push demanderait Cloud Functions et Firebase Cloud
  Messaging, donc l'offre payante Firebase.
- L'unicite du numero de telephone est verifiee cote client avant l'inscription,
  sans index unique cote base : deux inscriptions simultanees avec le meme
  numero restent possibles.
- Les photos passent par Cloudinary en preset non signe : le nom du preset est
  public, donc une personne mal intentionnee peut deposer des images dans votre
  compte. Reglez le preset sur un dossier `benigo`, une taille maximale et les
  formats acceptes, et surveillez la media library. Pour supprimer l'envoi non
  signe, il faut un backend qui signe les envois.
- Les fichiers de regles sont fournis pour etre colles dans la console ;
  ils peuvent aussi etre deplies avec `firebase deploy --only firestore:rules`.

`js/qrcode.min.js` est QRCode.js (MIT, davidshimjs), utilise pour le code de
remise.
