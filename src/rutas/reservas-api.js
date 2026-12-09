const { exigirSesion } = require("../middleware/autenticacion");
const express = require("express");
const { validarReserva } = require("../middleware/reservas");
const {
  validarReemplazoReserva,
  validarActualizacionReserva,
} = require("../middleware/cambios-reservas");

function crearRouterReservasApi(controlador) {
  const router = express.Router();
  router.get("/", controlador.listarApi);
  router.get("/consulta", controlador.consultarApi);
  router.get("/:id", controlador.obtenerApi);
  router.post("/", exigirSesion, validarReserva, controlador.crearApi);
  router.delete("/:id", exigirSesion, controlador.eliminarApi);
  router.put(
    "/:id",
    exigirSesion,
    validarReserva, // Valida los 6 campos básicos
    validarReemplazoReserva, // Valida que estén todos los campos editables y el estado
    controlador.reemplazarApi,
  );
  router.patch("/:id", exigirSesion, validarActualizacionReserva, controlador.actualizarApi);
  return router;
}
module.exports = { crearRouterReservasApi };
