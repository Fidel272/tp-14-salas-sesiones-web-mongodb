const bcrypt = require("bcryptjs");
const { Usuario } = require("../modelos/usuario");

// Construye un error de dominio de autenticación con su código HTTP asociado.
function rechazar(estado, mensaje) {
    const error = new Error(mensaje);
    error.estadoAuth = estado;
    throw error;
}

// Valida tipos, normaliza el email y revisa longitud/bytes de la contraseña.
function leerCredenciales(datos) {
    if (typeof datos?.email !== "string" || typeof datos?.clave !== "string") {
        rechazar(400, "Completá email y contraseña con texto.");
    }

    // Solo normalizamos el email; la clave se conserva tal como la escribió el usuario.
    const email = datos.email.trim().toLowerCase();
    const clave = datos.clave;

    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        rechazar(400, "Revisá el formato del email.");
    }

    // bcrypt trabaja hasta 72 bytes; truncates detecta si se excede ese límite.
    if (clave.length < 12 || bcrypt.truncates(clave)) {
        rechazar(400, "La contraseña debe tener al menos 12 caracteres y no superar 72 bytes.");
    }
    return { email, clave };
}
function usuarioPublico(usuario) {
    return { id: usuario.id, email: usuario.email };
}

// Registra una cuenta nueva guardando el hash de bcrypt (no inicia sesión).
async function registrar(datos) {
    const { email, clave } = leerCredenciales(datos);
    const claveHash = await bcrypt.hash(clave, 12);
    try {
        const usuario = await Usuario.create({ email, claveHash });
        return usuarioPublico(usuario);
    } catch (error) {
        // Código 11000 en MongoDB indica violación de índice único (email ya registrado).
        if (error.code === 11000) rechazar(409, "No se pudo registrar ese email. Usá otro o iniciá sesión.");
        throw error;
    }
}

// Verifica credenciales contra el hash almacenado usando bcrypt.compare.
async function autenticar(datos) {
    const { email, clave } = leerCredenciales(datos);
    // Busca el usuario por email e incluye explícitamente claveHash (oculto por defecto en el esquema).
    const usuario = await Usuario.findOne({ email }).select("+claveHash");
    if (!usuario) {
        rechazar(401, "Email o contraseña incorrectos.");
    }
    const coincide = await bcrypt.compare(clave, usuario.claveHash);
    if (!coincide) {
        rechazar(401, "Email o contraseña incorrectos.");
    }
    return usuarioPublico(usuario);
}
module.exports = { registrar, autenticar };