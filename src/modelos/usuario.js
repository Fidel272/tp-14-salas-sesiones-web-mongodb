const mongoose = require("mongoose");
// Definimos el esquema de cuenta de usuario (separado de Reserva).
const esquemaUsuario = new mongoose.Schema({
    // Identificador de cuenta; unique: true garantiza unicidad en MongoDB.
    email: { type: String, required: true, unique: true },
    // Hash generado con bcrypt; select: false evita exponerlo en lecturas habituales.
    claveHash: { type: String, required: true, select: false },
});
const Usuario = mongoose.model("Usuario", esquemaUsuario);
module.exports = { Usuario };