// firebase.js — Conexión del administrador (reemplaza a supabase.js)
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore, doc, getDoc, getDocs, setDoc, collection, query, orderBy }
  from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

// PEGA AQUÍ la misma configuración que en el catálogo (js/config.js)
const firebaseConfig = {
  apiKey: "AIzaSyCNh9B8ESO0kNDWKuYNcOp1emULeFLp_UU",
  authDomain: "vrx-catalogo-87084.firebaseapp.com",
  projectId: "vrx-catalogo-87084",
  storageBucket: "vrx-catalogo-87084.firebasestorage.app",
  messagingSenderId: "334190289571",
  appId: "1:334190289571:web:dfd46224920311febc5516"
};
const CLOUD_NAME = "nw5csm1w";
const PRESET = "vrx_catalogo";

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

export async function esAdmin(user) {
  return (await getDoc(doc(db, "admins", user.uid))).exists();
}

export function protegerPagina(rutaLogin) {
  return new Promise(resolve => {
    onAuthStateChanged(auth, async user => {
      if (user && await esAdmin(user)) return resolve(user);
      if (user) await signOut(auth);
      location.href = rutaLogin;
    });
  });
}

export async function subirImagen(file) {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("upload_preset", PRESET);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`, { method: "POST", body: fd });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error?.message || "No se pudo subir la imagen");
  return json.secure_url;
}

export async function listarCamisas() {
  const snap = await getDocs(query(collection(db, "camisas"), orderBy("created_at", "desc")));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

// Resumen que lee el catálogo público (catalogo/indice)
export async function reconstruirIndice(camisas) {
  await setDoc(doc(db, "catalogo", "indice"), {
    items: camisas.map(c => ({
      id: c.id, titulo: c.titulo, categoria: c.categoria,
      precio: c.precio, imagen: c.imagenes?.[0] || ""
    }))
  });
}