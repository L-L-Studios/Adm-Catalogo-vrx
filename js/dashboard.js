// dashboard.js — Todas las vistas de pedidos con Firebase
import {
  doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, collection, query, where,
  getCountFromServer, serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
import { signOut } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { auth, db, protegerPagina } from "./firebase.js";

const $ = id => document.getElementById(id);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const url = u => /^https:\/\//.test(u || "") ? esc(u) : "";
const dinero = n => "$" + Number(n || 0).toFixed(2);
const fecha = t => t?.toDate ? t.toDate().toLocaleString("es-SV") : "—";
const dia = s => s ? s.split("-").reverse().join("/") : "—"; // sin desfase de zona horaria
const corto = s => esc((s || "—").length > 30 ? s.slice(0, 30) + "..." : s || "—");
const imagen = (u, alto) => url(u) ? `<a href="${url(u)}" target="_blank" rel="noopener"><img src="${url(u)}" style="max-height:${alto}px;max-width:100%;border-radius:6px"></a>` : "Sin imagen";

const comunes = p => [`<strong>${esc(p.nombre)}</strong>`, esc(p.email)];
const personal = p => [`<small>${esc(p.id.slice(0, 8))}</small>`, ...comunes(p), esc(p.talla)];

const VISTAS = {
  pendientes: {
    titulo: "Pedidos pendientes", html: "pedidos-pendientes", col: "pedidos", estado: "pendiente", orden: "created_at",
    tbody: "tabla-pedidos", busca: "busqueda-pendientes", contador: "pedidos-actuales",
    fila: p => [...comunes(p), dinero(p.total)]
  },
  completados: {
    titulo: "Pedidos aprobados", html: "pedidos-aprobados", col: "pedidos", estado: "aprobado", orden: "aprobado_at",
    tbody: "tabla-completados", busca: "busqueda-completados",
    fila: p => [...comunes(p), dinero(p.total), fecha(p.aprobado_at), dia(p.fecha_entrega_max)]
  },
  rechazados: {
    titulo: "Pedidos rechazados", html: "pedidos-rechazados", col: "pedidos", estado: "rechazado", orden: "rechazado_at",
    tbody: "tabla-rechazados", busca: "busqueda-rechazados",
    fila: p => [...comunes(p), dinero(p.total), fecha(p.rechazado_at)]
  },
  personalizados: {
    titulo: "Pedidos personalizados", html: "pedidos-personalizados", col: "pedidos_personalizados", estado: "pendiente", orden: "created_at",
    tbody: "tabla-personalizados", busca: "busqueda-personalizados", contador: "pedidos-personalizados",
    fila: p => [...personal(p), corto(p.mensaje), imagen(p.imagen_url, 60), "Pendiente", fecha(p.created_at)]
  },
  personalizadosAprobados: {
    titulo: "Personalizados Aprobados", html: "personalizados-aprobados", col: "pedidos_personalizados", estado: "aprobado", orden: "aprobado_at",
    tbody: "tabla-aprobados", busca: "busqueda-aprobados", contador: "total-aprobados",
    fila: p => [...personal(p), corto(p.mensaje), fecha(p.aprobado_at)]
  },
  personalizadosRechazados: {
    titulo: "Personalizados Rechazados", html: "personalizados-rechazados", col: "pedidos_personalizados", estado: "rechazado", orden: "rechazado_at",
    tbody: "tabla-rechazados", busca: "busqueda-rechazados", contador: "total-rechazados",
    fila: p => [...personal(p), corto(p.motivo_rechazo), fecha(p.rechazado_at)]
  }
};

let actual = "pendientes", lista = [], turno = 0;
const modal = () => bootstrap.Modal.getOrCreateInstance($("modalPedido"));
const error = err => { console.error(err); Swal.fire("Error", err.message, "error"); };
const preguntar = opciones => Swal.fire({ showCancelButton: true, confirmButtonText: "Confirmar", cancelButtonText: "Cancelar", ...opciones });

async function cargarVista(nombre) {
  const v = VISTAS[nombre], mio = ++turno;
  actual = nombre;
  document.querySelectorAll(".aside-sidebar .nav-link").forEach(b =>
    b.classList.toggle("active", b.getAttribute("onclick") === `cargarVista('${nombre}')`));
  $("titulo-vista").textContent = v.titulo;
  try {
    const html = await (await fetch(`dashboard/${v.html}.html`)).text();
    if (mio !== turno) return;
    $("contenido").innerHTML = html;
    const snap = await getDocs(query(collection(db, v.col), where("estado", "==", v.estado)));
    if (mio !== turno) return;
    const ms = p => p[v.orden]?.toMillis?.() || 0;
    lista = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => ms(b) - ms(a));
    if (v.contador) $(v.contador).textContent = lista.length;
    pintar();
    $(v.busca).addEventListener("input", pintar);
    $("btn-refrescar")?.addEventListener("click", () => cargarVista(nombre));
    $("btn-refrescar-pers")?.addEventListener("click", () => cargarVista(nombre));
    if (nombre === "pendientes") await extrasPendientes(mio);
  } catch (err) { error(err); }
}

function pintar() {
  const v = VISTAS[actual], q = $(v.busca).value.trim().toLowerCase();
  const filas = lista.filter(p => `${p.nombre} ${p.email}`.toLowerCase().includes(q));
  $(v.tbody).innerHTML = filas.map(p => `<tr>${v.fila(p).map(c => `<td>${c}</td>`).join("")}
    <td class="text-end"><button class="btn btn-sm btn-primary" onclick="verPedido('${esc(p.id)}')">Ver</button></td></tr>`).join("")
    || `<tr><td colspan="9" class="text-center text-muted py-4">No hay pedidos</td></tr>`;
}

async function extrasPendientes(mio) {
  const total = await getCountFromServer(query(collection(db, "pedidos"), where("estado", "in", ["pendiente", "aprobado", "rechazado"])));
  const cfg = await getDoc(doc(db, "config", "tienda"));
  if (mio !== turno) return;
  $("pedidos-totales").textContent = total.data().count;
  $("input-proxima-fecha").value = cfg.data()?.proxima_entrega || "";
  $("guardar-proxima-fecha").onclick = async () => {
    const proxima_entrega = $("input-proxima-fecha").value;
    if (!proxima_entrega) return Swal.fire("Aviso", "Selecciona una fecha", "info");
    try {
      await setDoc(doc(db, "config", "tienda"), { proxima_entrega }, { merge: true });
      localStorage.setItem("fecha-proxima-actualizada", Date.now());
      bootstrap.Modal.getInstance($("modal-proxima-fecha"))?.hide();
      Swal.fire("Guardada", "Fecha actualizada", "success");
    } catch (err) { error(err); }
  };
}

function verPedido(id) {
  const p = lista.find(x => x.id === id);
  const dato = (t, v) => v ? `<p class="mb-1"><strong>${t}:</strong> ${esc(v)}</p>` : "";
  $("pedido-info").innerHTML = dato("Cliente", p.nombre) + dato("Email", p.email) + dato("WhatsApp", p.whatsapp)
    + dato("Dirección", p.direccion) + dato("Talla", p.talla) + dato("Mensaje", p.mensaje)
    + dato("Fecha del pedido", fecha(p.created_at)) + dato("Entrega máxima", p.fecha_entrega_max && dia(p.fecha_entrega_max))
    + dato("Costo adicional", p.costo_extra_admin && dinero(p.costo_extra_admin))
    + dato("Motivo del rechazo", p.motivo_rechazo) + dato("Total", p.total && dinero(p.total));
  $("pedido-camisas").innerHTML = p.camisas
    ? p.camisas.map(c => `<div class="col-md-6"><div class="card h-100"><div class="card-body">
        <h6>${esc(c.nombre)}</h6>
        <p class="mb-1">Talla: ${esc(c.talla)} | Color: ${esc(c.color)}</p>
        <p class="mb-1">${Number(c.cantidad)} x ${dinero(c.precio)}</p>
        ${dato("Extra solicitado", c.costo_extra)}${imagen(c.imagen, 160)}</div></div></div>`).join("")
    : `<div class="col-12 text-center">${imagen(p.imagen_url, 300)}</div>`;

  const botones = [["Cerrar", "secondary"]];
  const e = VISTAS[actual].estado;
  if (e === "pendiente") botones.push(["Rechazar", "danger", rechazar], ["Aprobar", "success", aprobar]);
  if (e === "rechazado") botones.push(["Reconsiderar", "warning", reconsiderar]);
  if (e !== "pendiente") botones.push(["Eliminar", "danger", eliminar]);
  document.querySelector("#modalPedido .modal-footer").replaceChildren(...botones.map(([texto, color, accion]) => {
    const b = document.createElement("button");
    b.className = `btn btn-${color}`;
    b.textContent = texto;
    b.onclick = () => { modal().hide(); accion?.(p).catch(error); };
    return b;
  }));
  modal().show();
}

async function cambiar(p, datos) {
  await updateDoc(doc(db, VISTAS[actual].col, p.id), datos);
  await Swal.fire({ icon: "success", title: "Listo", timer: 1200, showConfirmButton: false });
  cargarVista(actual);
}

async function aprobar(p) {
  const normal = VISTAS[actual].col === "pedidos";
  const r = await preguntar({
    title: "Aprobar pedido",
    html: normal ? `<label>Costo extra adicional</label><input id="extra" type="number" min="0" step="0.01" value="0" class="form-control mb-3">
      <label>Fecha máxima de entrega</label><input id="entrega" type="date" class="form-control">` : esc(p.nombre),
    preConfirm: () => {
      if (!normal) return {};
      const extra = Number($("extra").value), entrega = $("entrega").value;
      if (extra < 0 || !entrega) return Swal.showValidationMessage("Revisa el costo y la fecha");
      return { costo_extra_admin: extra, fecha_entrega_max: entrega, total: Number((p.total + extra).toFixed(2)) };
    }
  });
  if (r.isConfirmed) await cambiar(p, { estado: "aprobado", aprobado_at: serverTimestamp(), ...r.value });
}

async function rechazar(p) {
  const r = await preguntar({
    title: "Rechazar pedido", input: "textarea", inputLabel: "Motivo del rechazo",
    inputValidator: v => !v.trim() && "Escribe el motivo"
  });
  if (r.isConfirmed) await cambiar(p, { estado: "rechazado", motivo_rechazo: r.value.trim(), rechazado_at: serverTimestamp() });
}

async function reconsiderar(p) {
  const r = await preguntar({ title: "¿Volver a pendientes?", icon: "question" });
  if (r.isConfirmed) await cambiar(p, { estado: "pendiente" });
}

async function eliminar(p) {
  const r = await preguntar({ title: "¿Eliminar definitivamente?", icon: "warning" });
  if (!r.isConfirmed) return;
  await deleteDoc(doc(db, VISTAS[actual].col, p.id));
  cargarVista(actual);
}

window.cargarVista = cargarVista;
window.verPedido = verPedido;
window.logout = async () => { await signOut(auth); localStorage.clear(); location.href = "index.html"; };

const user = await protegerPagina("index.html");
$("admin-name").textContent = user.email.split("@")[0];
cargarVista("pendientes");