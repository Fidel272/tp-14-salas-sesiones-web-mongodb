const { exigirSesion } = require("../middleware/autenticacion");
const express = require("express");

const {
  prepararAreaReservas,
  validarReserva,
} = require("../middleware/reservas");

function crearRouterReservas(controlador) {
  const router = express.Router();
  router.use(prepararAreaReservas);
  router.get("/", controlador.listar);
  router.get("/nueva", exigirSesion, controlador.mostrarFormulario);
  router.post("/", exigirSesion, validarReserva, controlador.crear);
  router.get("/:id/editar", exigirSesion, controlador.mostrarEdicion);
  router.post("/:id/editar", exigirSesion, controlador.guardarEdicion);
  router.get("/:id/estado", exigirSesion, controlador.mostrarCambioEstado);
  router.post("/:id/estado", exigirSesion, controlador.guardarCambioEstado);
  router.get("/:id/eliminar", exigirSesion, controlador.mostrarEliminacion);
  router.post("/:id/eliminar", exigirSesion, controlador.eliminarWeb);
  router.get("/:id", controlador.mostrarDetalle);
  return router;
}

module.exports = {
  crearRouterReservas,
};
