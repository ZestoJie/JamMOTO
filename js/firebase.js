import { initializeApp } from "firebase/app";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyA9MPgDDMQoAep0DkM4R405TKjWO1mwL5c",
  authDomain: "jammoto-d0dfb.firebaseapp.com",
  projectId: "jammoto-d0dfb",
  storageBucket: "jammoto-d0dfb.firebasestorage.app",
  messagingSenderId: "59844279759",
  appId: "1:59844279759:web:5972a42a3ab1703fc4e6ba"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
import {
  getFirestore
} from
"https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

import {
  getAuth,
  signInAnonymously
} from
"https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app);
export const auth = getAuth(app);

await signInAnonymously(auth);