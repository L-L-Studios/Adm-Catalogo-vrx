import { doc, addDoc, updateDoc, deleteDoc, collection, serverTimestamp }
  from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
import { db, protegerPagina, subirImagen, listarCamisas, reconstruirIndice } from "../js/firebase.js";

const $ = id => document.getElementById(id);
const modal = new bootstrap.Modal($("modalCamisa"));
let camisas = [], actuales = [], nuevas = [], colores = [], editandoID = null;
const tallas = new Set();
const aviso = text => Swal.fire({ icon: "warning", title: "Aviso", text });

function pintarTallas() {
  document.querySelectorAll(".talla").forEach(t => t.classList.toggle("active", tallas.has(t.dataset.talla)));
}
document.querySelectorAll(".talla").forEach(t => t.addEventListener("click", () => {
  const v = t.dataset.talla;
  tallas.has(v) ? tallas.delete(v) : tallas.add(v);
  pintarTallas();
}));

function pintarColores() {
  $("colores").replaceChildren(...colores.map((c, i) => {
    const d = document.createElement("div");
    d.className = "color-item";
    d.style.background = c.hex;
    d.title = c.name;
    d.onclick = () => { colores.splice(i, 1); pintarColores(); };
    return d;
  }));
}

function pintarImagenes() {
  const mini = (src, lista, i) => {
    const img = document.createElement("img");
    img.src = src;
    img.className = "preview-img";
    img.onclick = () => { lista.splice(i, 1); pintarImagenes(); };
    return img;
  };
  $("preview").replaceChildren(
    ...actuales.map((u, i) => mini(u, actuales, i)),
    ...nuevas.map((f, i) => mini(URL.createObjectURL(f), nuevas, i)));
}

function abrir(c) {
  $("formCamisa").reset();
  editandoID = c?.id || null;
  actuales = [...(c?.imagenes || [])];
  nuevas = [];
  colores = [...(c?.colores || [])];
  tallas.clear();
  (c?.tallas || []).forEach(t => tallas.add(t));
  for (const k of ["titulo", "categoria", "precio", "descripcion"]) $(k).value = c?.[k] ?? "";
  $("modalTitle").textContent = c ? "Editar Camisa" : "Nueva Camisa";
  const cats = [...new Set(camisas.map(x => x.categoria))];
  $("selectCategoria").replaceChildren(new Option("— seleccionar —", ""), ...cats.map(x => new Option(x, x)));
  pintarTallas(); pintarColores(); pintarImagenes();
  modal.show();
}

async function cargarTabla() {
  camisas = await listarCamisas();
  actualizarDatosPaginacion(camisas);
  if ($("filtro").value) aplicarFiltroPaginacion($("filtro").value);
}

async function sincronizar() {
  await cargarTabla();
  await reconstruirIndice(camisas);
}

$("btnAddImage").onclick = () => $("imagenes").click();
$("imagenes").addEventListener("change", e => {
  const files = [...e.target.files];
  e.target.value = "";
  if (actuales.length + nuevas.length + files.length > 6) return aviso("Máximo 6 imágenes");
  nuevas.push(...files);
  pintarImagenes();
});
$("filtro").addEventListener("input", e => aplicarFiltroPaginacion(e.target.value));

$("formCamisa").addEventListener("submit", async e => {
  e.preventDefault();
  const titulo = $("titulo").value.trim();
  const categoria = $("categoria").value.trim();
  if (!titulo || !categoria) return aviso("Completa los campos obligatorios");
  $("btnGuardar").disabled = true;
  try {
    const subidas = await Promise.all(nuevas.map(subirImagen));
    const datos = {
      titulo, categoria,
      precio: Number($("precio").value || 0),
      descripcion: $("descripcion").value.trim(),
      imagenes: [...actuales, ...subidas],
      tallas: [...tallas],
      colores
    };
    if (editandoID) await updateDoc(doc(db, "camisas", editandoID), datos);
    else await addDoc(collection(db, "camisas"), { ...datos, created_at: serverTimestamp() });
    await sincronizar();
    modal.hide();
    Swal.fire({ icon: "success", title: "Guardado", timer: 1200, showConfirmButton: false });
  } catch (err) {
    console.error(err);
    aviso("Error guardando: " + err.message);
  } finally {
    $("btnGuardar").disabled = false;
  }
});

// Funciones que usan los onclick del HTML y de la paginación
window.abrirModalCrear = () => abrir();
window.editar = id => abrir(camisas.find(c => c.id === id));
window.agregarCategoria = () => { if (!$("categoria").value.trim()) aviso("Escribe una categoría"); };
window.addColor = () => {
  const name = $("colorName").value.trim();
  if (!name) return aviso("Escribe el nombre del color");
  if (colores.length >= 6) return aviso("Máximo 6 colores");
  colores.push({ name, hex: $("colorPicker").value });
  $("colorName").value = "";
  pintarColores();
};
window.ver = id => {
  const c = camisas.find(x => x.id === id);
  $("verTitulo").textContent = c.titulo;
  $("verCategoria").textContent = c.categoria;
  $("verPrecio").textContent = Number(c.precio).toFixed(2);
  $("verDescripcion").textContent = c.descripcion || "";
  $("verTallas").textContent = (c.tallas || []).join(", ") || "—";
  $("verImagenes").replaceChildren(...(c.imagenes || []).map(src =>
    Object.assign(document.createElement("img"), { src, className: "preview-img" })));
  $("verColores").replaceChildren(...(c.colores || []).map(col => {
    const d = document.createElement("div");
    d.className = "color-item";
    d.title = col.name;
    d.style.background = col.hex;
    return d;
  }));
  bootstrap.Modal.getOrCreateInstance($("modalVer")).show();
};
window.eliminar = async id => {
  const r = await Swal.fire({ title: "¿Eliminar este producto?", icon: "warning", showCancelButton: true, confirmButtonText: "Sí, eliminar" });
  if (!r.isConfirmed) return;
  try {
    await deleteDoc(doc(db, "camisas", id));
    await sincronizar();
  } catch (err) {
    console.error(err);
    aviso("Error eliminando: " + err.message);
  }
};

await protegerPagina("../index.html");
await cargarTabla();