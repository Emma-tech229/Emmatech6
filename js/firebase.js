/* Point unique d'import du SDK Firebase (v10 modulaire, servi par Google).
   La version est figee pour que le site reste stable. */
export {
  initializeApp
} from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js';

export {
  getAuth,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  updateProfile,
  deleteUser
} from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js';

export {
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
} from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js';
