import { signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { auth, esAdmin } from "./firebase.js";

const pass = document.getElementById("input-pass");
const icon = document.getElementById("input-icon");
icon.addEventListener("click", () => {
  const ver = pass.type === "password";
  pass.type = ver ? "text" : "password";
  icon.classList.toggle("ph-eye", !ver);
  icon.classList.toggle("ph-eye-slash", ver);
});

const Toast = Swal.mixin({ toast: true, position: "top-end", showConfirmButton: false, timer: 2200 });

document.getElementById("login-form").addEventListener("submit", async e => {
  e.preventDefault();
  const correo = document.getElementById("input-user").value.trim();
  try {
    const { user } = await signInWithEmailAndPassword(auth, correo, pass.value);
    if (!await esAdmin(user)) {
      await signOut(auth);
      return Toast.fire({ icon: "error", title: "Esta cuenta no es administradora" });
    }
    // dashboard.js todavía usa estas claves
    localStorage.setItem("admin_logged", "true");
    localStorage.setItem("admin_user", correo.split("@")[0]);
    location.href = "dashboard-catalogo.html";
  } catch (err) {
    console.error(err);
    Toast.fire({ icon: "error", title: "Correo o contraseña incorrectos" });
  }
});