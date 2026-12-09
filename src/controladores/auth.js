// Controladores de autenticación (Express).
const { nombreCookie, opcionesCookie } = require("../config/sesion");
const usuarios = require("../servicios/usuarios");

// Determina si la petición entra por el prefijo de API (/api/auth) o por la web.
function esApi(req) {
    return req.baseUrl === "/api/auth";
}

// Renderiza la vista del formulario para crear una cuenta nueva.
function mostrarRegistro(req, res) {
    res.render("auth/registro", { titulo: "Crear cuenta", error: "", email: "" });
}

// Procesa el alta de usuario sin abrir sesión y responde con código 201.
async function registrar(req, res) {
    const usuario = await usuarios.registrar(req.body);
    if (esApi(req)) {
        return res.status(201).json({ usuario });
    }
    res.status(201).render("auth/registrado", {
        titulo: "Cuenta creada",
        email: usuario.email
    });
}

// Traduce errores esperados del servicio de auth (400, 401, 409) a JSON o vista.
function manejarErrorAuth(error, req, res, next) {
    if (!error.estadoAuth) {
        return next(error);
    }
    if (esApi(req)) {
        return res.status(error.estadoAuth).json({ error: error.message });
    }

    // Conservamos el email ingresado para corregir, pero jamás devolvemos la clave.
    const email = typeof req.body?.email === "string" ? req.body.email : "";
    const esLogin = req.path === "/login";
    res.status(error.estadoAuth).render(esLogin ? "auth/login" : "auth/registro", {
        titulo: esLogin ? "Iniciar sesión" : "Crear cuenta",
        error: error.message,
        email,
    });
}

// Renderiza la vista del formulario de inicio de sesión.
function mostrarLogin(req, res) {
    res.render("auth/login", { titulo: "Iniciar sesión", error: "", email: "" });
}

// Controlador asíncrono de inicio de sesión (Express).
async function ingresar(req, res, next) {
    // 1. Verifica credenciales y obtiene los datos del usuario autenticado
    const usuario = await usuarios.autenticar(req.body);
    // 2. Genera un nuevo ID de sesión para mitigar ataques de session fixation
    req.session.regenerate((error) => {
        if (error) return next(error);
        // 3. Guarda los datos mínimos necesarios del usuario en la nueva sesión
        req.session.usuario = usuario;
        // 4. Persiste la sesión antes de responder o redirigir
        req.session.save((fallo) => {
            if (fallo) return next(fallo);
            // 5. Responde con JSON si el cliente consume la API
            if (esApi(req)) return res.json({ usuario });
            // 6. Redirige con 303 (Post/Redirect/Get) en peticiones de formulario/navegador
            res.redirect(303, "/reservas");
        });
    });
}

// Controlador de cierre de sesión (Express).
function verSesion(req, res) {
    if (!req.session.usuario) return res.status(401).json({ error: "Iniciá sesión." });
    res.json({ usuario: req.session.usuario });
}

// Controlador de cierre de sesión (Express).
function salir(req, res, next) {
    req.session.destroy((error) => {
        if (error) return next(error);
        res.clearCookie(nombreCookie, opcionesCookie);
        if (esApi(req)) return res.sendStatus(204);
        res.redirect(303, "/auth/login");
    });
}

module.exports = { mostrarRegistro, registrar, mostrarLogin, ingresar, verSesion, salir, manejarErrorAuth };