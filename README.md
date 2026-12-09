# Trabajo Práctico 14: Reservas con autenticación y sesiones

Este proyecto corresponde a la Unidad 14 del curso de Desarrollo Back-end con Node.js. Amplía el sistema de reservas de salas desarrollado en el TP13 (`tp-13-salas-consultas-web-mongodb`), incorporando registro de cuentas de usuario, autenticación mediante contraseñas protegidas con hash (`bcryptjs`), gestión de sesiones persistentes en MongoDB (`express-session` y `connect-mongo`) y protección de todas las operaciones de escritura tanto en la aplicación web como en la API REST.

Las consultas públicas (`GET /reservas`, `GET /reservas/:id`, `GET /api/reservas`, `GET /api/reservas/consulta` y `GET /api/reservas/:id`) continúan disponibles sin necesidad de iniciar sesión, conservando la búsqueda literal por fragmento del estudiante, el filtro exacto por sala, el ordenamiento determinista y la paginación.

## 1. Origen del proyecto y base de datos

El repositorio parte de la versión funcional del TP13 (`tp-13-salas-consultas-web-mongodb`), manteniendo intacta la arquitectura por capas, los modelos, validaciones y reglas de consulta de reservas, y sumando los módulos de autenticación y sesiones.

Para esta unidad se utiliza una base de datos independiente en MongoDB Atlas (sin vaciar ni modificar `reservas_salas_u13`):

* **Base de datos:** `reservas_salas_u14`
* **Colecciones:**
  * `reservas`: documentos de reservas de salas.
  * `usuarios`: cuentas registradas (`email` con índice único y `claveHash`).
  * `sesiones`: almacén persistente de sesiones administrado por `connect-mongo`.

### Versiones y tecnologías

* **Node.js:** 22.22.0
* **Sistema de módulos:** CommonJS
* **Express:** 5.2.1
* **Mongoose:** 9.12.1
* **EJS:** 6.0.1
* **express-ejs-layouts:** 2.5.1
* **Morgan:** 1.12.1
* **bcryptjs:** 3.0.3
* **express-session:** 1.18.2
* **connect-mongo:** 5.1.0
* **Prettier:** 3.9.9
* **ESLint:** 10.15.0
* **MongoDB Atlas:** base de datos en la nube.
* **Postman:** herramienta para probar endpoints HTTP y comportamiento de cookies.

## 2. Configuración del entorno y variables

### Requisitos previos

* Node.js y npm instalados.
* Cuenta y clúster activo en MongoDB Atlas con acceso de red autorizado.
* Postman para ejecutar y verificar las solicitudes HTTP.

### Variables de entorno

El archivo `.env.example` contiene la plantilla de configuración sin valores privados:

```env
PORT=3000
NODE_ENV=development
MONGODB_URI=mongodb+srv://USUARIO:CLAVE@HOST/reservas_salas_u14?retryWrites=true&w=majority
SESSION_SECRET=
```

Para configurar el entorno local:

1. Crear un archivo `.env` en la raíz del proyecto a partir de `.env.example`.
2. Completar `MONGODB_URI` con las credenciales reales de MongoDB Atlas apuntando a `reservas_salas_u14`.
3. Generar un valor aleatorio de al menos 32 caracteres para `SESSION_SECRET` ejecutando una única vez en terminal:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

4. Pegar el resultado en `SESSION_SECRET` dentro de `.env` y mantenerlo estable entre reinicios para conservar las sesiones vigentes.

**Importante:** el archivo `.env` permanece excluido del repositorio mediante `.gitignore`. No se publican credenciales, URIs reales, secretos ni cookies en el repositorio.

### Configuración DNS y conexión

En `src/config/base-datos.js` se conserva el ajuste DNS utilizado para resolver el clúster de Atlas en el entorno local. En `src/index.js`, después de conectar a MongoDB y antes de levantar el servidor HTTP, se ejecuta `await Usuario.init()` para garantizar que el índice único de `email` esté creado antes de recibir solicitudes.

## 3. Instalación, comandos de inicio y calidad de código

### Instalar dependencias

```bash
npm ci
```

### Comprobar la conexión a MongoDB Atlas

```bash
node --env-file=.env scripts/comprobar-conexion.js
```

### Verificar formato y calidad del código

```bash
npm run check
```

### Iniciar el servidor en entorno local

```bash
npm run start:local
```

O bien:

```bash
node --env-file=.env src/index.js
```

Una vez iniciado, acceder desde el navegador a:

`http://localhost:3000/reservas`

### Datos reconocibles de prueba

Si la base `reservas_salas_u14` inicia vacía, registrar una cuenta ficticia, iniciar sesión y cargar desde `/reservas/nueva` registros de práctica con los campos válidos del TP13 (por ejemplo `Ana Alba`, `ana.alba@example.com`, `Sala Norte`, `2026-11-18`, `Mañana`, `1` persona), conservando registros de referencia y utilizando un registro desechable para probar edición, cambio de estado y eliminación con confirmación.

## 4. Arquitectura de autenticación, sesiones y autorización

### 4.1. Módulos incorporados

1. **Modelo de usuario (`src/modelos/usuario.js`):**
   * Define `email` (`String`, `required: true`, `unique: true`) y `claveHash` (`String`, `required: true`, `select: false`).
   * Nunca almacena contraseñas en texto plano; `select: false` evita incluir `claveHash` en consultas habituales.

2. **Servicio de usuarios (`src/servicios/usuarios.js`):**
   * Centraliza las reglas compartidas entre web y API (`leerCredenciales`, `registrar` y `autenticar`).
   * Verifica tipos textuales, normaliza **únicamente** el email (`trim().toLowerCase()`) y exige contraseñas de al menos `12` caracteres y hasta `72` bytes (`bcrypt.truncates`), conservando la clave tal como fue ingresada.
   * `registrar`: genera el hash con costo `12` (`await bcrypt.hash(clave, 12)`), guarda el documento y traduce errores de clave duplicada (`11000`) a estado `409`. Devuelve únicamente `{ id, email }`.
   * `autenticar`: busca el usuario por email solicitando explícitamente `.select("+claveHash")` y comprueba la contraseña mediante `await bcrypt.compare(clave, usuario.claveHash)`. Ante email inexistente o contraseña incorrecta responde `401` con el mensaje genérico `"Email o contraseña incorrectos."`.

3. **Configuración de sesiones (`src/config/sesion.js`):**
   * Configura `express-session` respaldado por `MongoStore.create({ client: mongoose.connection.getClient(), collectionName: "sesiones" })`, reutilizando la conexión abierta por Mongoose sin abrir una segunda conexión.
   * Utiliza la cookie `reservas.sid` con atributos `path: "/"`, `httpOnly: true`, `sameSite: "lax"`, `secure: process.env.NODE_ENV === "production"` y duración de 1 hora (`maxAge: 60 * 60 * 1000`), con `resave: false` y `saveUninitialized: false`.
   * Exporta el middleware `compartirUsuario`, que copia `req.session.usuario ?? null` en `res.locals.usuario` y establece `Cache-Control: no-store`.

4. **Controlador y rutas de autenticación (`src/controladores/auth.js` y `src/rutas/auth.js`):**
   * **Registro:** `GET /auth/registro`, `POST /auth/registro` (web) y `POST /api/auth/registro` (API). Responde `201` sin abrir sesión automáticamente.
   * **Ingreso:** `GET /auth/login`, `POST /auth/login` (web) y `POST /api/auth/login` (API). Al autenticar correctamente ejecuta `req.session.regenerate(...)`, guarda `req.session.usuario` y espera `req.session.save(...)` antes de responder JSON (`200`) o redirigir (`303` a `/reservas`).
   * **Consulta de sesión:** `GET /api/auth/sesion` responde `200` con `{ usuario }` si hay sesión activa o `401` si no la hay.
   * **Salida:** `POST /auth/salir` (web) y `POST /api/auth/salir` (API). Ejecuta `req.session.destroy(...)` y `res.clearCookie(nombreCookie, opcionesCookie)`, respondiendo `204` en API y redirigiendo `303` a `/auth/login` en web.

5. **Protección de escrituras (`src/middleware/autenticacion.js`, `src/rutas/reservas.js` y `src/rutas/reservas-api.js`):**
   * `exigirSesion` verifica `req.session.usuario`. Si no existe sesión válida, responde `401` en JSON para rutas `/api/*` y redirige `303` a `/auth/login` para rutas web sin ejecutar la operación.
   * Se aplica antes de validaciones y controladores en `POST`, `PUT`, `PATCH` y `DELETE` de `/api/reservas`, y en todos los `GET` de formularios de alta/edición/estado/eliminación y sus respectivos `POST` en `/reservas`.

6. **Vistas (`views/auth/` y `views/partials/encabezado.ejs`):**
   * Formularios `registro.ejs` y `login.ejs` (conservando email en caso de error, nunca la contraseña) y vista de confirmación `registrado.ejs`.
   * El encabezado y las vistas de listado y detalle adaptan los enlaces de navegación y acciones según `usuario` (`Sesión: email` y botón `Cerrar sesión`, o enlaces `Crear cuenta` e `Iniciar sesión`).

## 5. Mapa de rutas de la aplicación

| Función                | Interfaz Web                                                  | API REST                                                                   | Acceso                     |
| ---------------------- | ------------------------------------------------------------- | -------------------------------------------------------------------------- | -------------------------- |
| Registro de cuenta     | `GET /auth/registro`, `POST /auth/registro`                   | `POST /api/auth/registro`                                                  | Público                    |
| Inicio de sesión       | `GET /auth/login`, `POST /auth/login`                         | `POST /api/auth/login`                                                     | Público                    |
| Estado de sesión       | Encabezado (`res.locals.usuario`)                             | `GET /api/auth/sesion`                                                     | Público / `401` sin sesión |
| Cierre de sesión       | `POST /auth/salir`                                            | `POST /api/auth/salir`                                                     | Sesión activa              |
| Consultas de reservas  | `GET /reservas`, `GET /reservas/:id`                          | `GET /api/reservas`, `GET /api/reservas/consulta`, `GET /api/reservas/:id` | Público                    |
| Escrituras de reservas | `GET/POST /reservas/nueva`, `/editar`, `/estado`, `/eliminar` | `POST /api/reservas`, `PUT/PATCH/DELETE /api/reservas/:id`                 | Requiere sesión            |

## 6. Matriz de comprobaciones y evidencias observadas

Las pruebas se ejecutaron sobre `http://localhost:3000` con `NODE_ENV=development` conectado a `reservas_salas_u14`. En Postman se utilizó `Authorization: No Auth` y las credenciales en `Body -> raw -> JSON` (nunca en `Params`).


### 6.1. Comprobaciones en Postman (API y formularios directos)

| Caso probado | Solicitud | Resultado esperado | Resultado observado |
|---|---|---|---|
| Registro válido | `POST /api/auth/registro` | `201 Created`, con `id` y `email`, sin exponer `claveHash`. | `201 Created`, devolviendo `{ "usuario": { "id": "...", "email": "estudiante@example.com" } }`. |
| Registro duplicado | `POST /api/auth/registro` (mismo email). | `409 Conflict`. | `409 Conflict`, con mensaje: `"No se pudo registrar ese email. Usá otro o iniciá sesión."`. |
| Registro con clave corta | `POST /api/auth/registro` (clave de menos de 12 caracteres). | `400 Bad Request`. | `400 Bad Request`, sin crear documentos en `usuarios`. |
| Login inválido | `POST /api/auth/login` (contraseña incorrecta de 12 o más caracteres). | `401 Unauthorized`. | `401 Unauthorized`, con mensaje genérico: `"Email o contraseña incorrectos."`. |
| Login válido | `POST /api/auth/login` (credenciales válidas). | `200 OK`, usuario público y cookie `reservas.sid`. | `200 OK`, con `{ "usuario": ... }` y cookie `reservas.sid` (`HttpOnly`, `SameSite=Lax`). |
| Consultar sesión activa | `GET /api/auth/sesion` (con cookie `reservas.sid`). | `200 OK`, con `id` y `email`. | `200 OK`, devolviendo `{ "usuario": { "id": "...", "email": "estudiante@example.com" } }`. |
| Escrituras con sesión | `POST /api/reservas`, `PUT`, `PATCH` y `DELETE /api/reservas/:id`. | `201`, `200`, `200` y `204`, respectivamente. | Operaciones ejecutadas correctamente en MongoDB y verificadas en la vista web. |
| Validaciones con sesión | `POST /api/reservas` (datos inválidos) y `GET /api/reservas/:id` (ID inexistente). | `400 Bad Request` y `404 Not Found`. | Se conservaron las respuestas `400` y `404`. La autenticación no omite las validaciones de negocio. |
| Cierre de sesión | `POST /api/auth/salir`, seguido de `GET /api/auth/sesion`. | `204 No Content` y luego `401 Unauthorized`. | `204` sin cuerpo. La consulta posterior de sesión respondió `401`. |
| Escrituras sin sesión (API) | `POST`, `PUT`, `PATCH` y `DELETE /api/reservas` (sin cookie). | `401 Unauthorized`, sin modificar datos. | Todas las solicitudes respondieron `401`, con el mensaje `"Iniciá sesión para modificar datos."`. Los registros permanecieron intactos. |
| Escrituras sin sesión (Web) | `POST /reservas`, `/editar`, `/estado` y `/eliminar` (`x-www-form-urlencoded`, sin seguir redirecciones). | `303 See Other`, redirigiendo a `/auth/login`, sin guardar cambios. | Todas las solicitudes devolvieron `303`, con la cabecera `Location: /auth/login`, sin alterar la base de datos. |
            |

### 6.2. Comprobaciones en navegador y persistencia

| Caso probado | Acción en navegador | Resultado esperado | Resultado observado |
|---|---|---|---|
| Aislamiento de clientes | Ingresar en Postman y abrir `http://localhost:3000/reservas` en el navegador. | El navegador no hereda la sesión de Postman. | El encabezado mostró `Crear cuenta` e `Iniciar sesión`, identificando al navegador como cliente anónimo. |
| Registro y login web | Registrar una cuenta en `/auth/registro` e iniciar sesión en `/auth/login`. | El registro no inicia sesión automáticamente. El login redirige a `/reservas` y muestra el email. | `/auth/registro` mostró la confirmación sin iniciar sesión. Tras el login, apareció `Sesión: <email>` y el botón `Cerrar sesión`. |
| Consultas públicas sin sesión | Cerrar sesión y utilizar la búsqueda `q`, el filtro `sala`, el ordenamiento y la paginación en `/reservas`. | `200 OK`, con consultas y paginación funcionando correctamente. | El listado, los filtros, la paginación y el detalle permanecieron accesibles sin sesión. Los enlaces de escritura permanecieron ocultos. |
| Acceso directo a formularios sin sesión | Visitar `/reservas/nueva` o `/reservas/:id/editar` sin iniciar sesión. | Redirección `303 See Other` hacia `/auth/login`. | El sistema redirigió automáticamente al formulario de inicio de sesión. |
| CRUD completo con sesión | Iniciar sesión, crear una reserva, editarla, cambiar su estado y eliminarla mediante confirmación. | Operaciones exitosas y cambios reflejados en la API. | El ciclo CRUD completo se ejecutó correctamente y se verificó mediante `GET /api/reservas/consulta` y `GET /api/reservas/:id`. |
| Persistencia entre reinicios | Detener el servidor (`Ctrl+C`) con una sesión activa y reiniciarlo utilizando el mismo `.env` (`SESSION_SECRET` y URI de conexión). | La sesión vigente permanece activa después del reinicio. | Al recargar `/reservas`, el email continuó visible en el encabezado sin solicitar nuevamente la contraseña. |
| Invalidación al cerrar sesión | Pulsar `Cerrar sesión` y volver a cargar `/reservas`. | La sesión se destruye y la cookie se invalida. | El sistema redirigió a `/auth/login`. Al volver a `/reservas`, la sesión activa ya no estaba disponible. La cuenta permaneció registrada y permitió iniciar sesión nuevamente. |


## 7. Explicación del funcionamiento comprobado

* **¿Qué se guarda en `usuarios` y en `sesiones`?**
  En la colección `usuarios` se almacenan los datos permanentes de cada cuenta: el `email` normalizado (con índice único) y `claveHash` (el hash generado por `bcryptjs`, nunca la contraseña original). En la colección `sesiones` se guardan los registros temporales de sesiones activas administrados por `connect-mongo`, conteniendo los datos públicos del usuario autenticado (`id` y `email`) y la fecha de vencimiento de la sesión.

* **¿Por qué no comparamos dos hashes nuevos?**
  Porque `bcryptjs` incorpora una sal aleatoria distinta cada vez que ejecuta `bcrypt.hash(...)`. Si volviéramos a hashear la contraseña ingresada en el login, obtendríamos una cadena diferente al `claveHash` guardado aunque la contraseña fuera correcta. Por eso utilizamos `bcrypt.compare(clave, usuario.claveHash)`, que extrae la sal y el costo almacenados dentro de `claveHash` para comprobar si la contraseña coincide.

* **¿Qué envía la cookie?**
  La cookie `reservas.sid` envía únicamente el identificador de sesión firmado por `express-session` usando `SESSION_SECRET`. No transporta la contraseña ni el hash del usuario; funciona como un comprobante que permite al servidor localizar la sesión correspondiente en MongoDB y verificar que no haya sido alterada.

* **¿Por qué registrar no inicia sesión?**
  Porque crear una cuenta y autenticarse son operaciones con responsabilidades distintas: el registro valida datos, genera el hash y persiste el usuario en MongoDB (`201`), mientras que el inicio de sesión verifica credenciales y genera una nueva sesión con su cookie (`regenerate` + `save`). Mantenerlas separadas evita acoplar el alta de cuenta con la gestión de cookies de sesión.

* **¿Qué se invalida al salir?**
  Al ejecutar `POST /auth/salir` o `POST /api/auth/salir`, `req.session.destroy(...)` elimina el documento de esa sesión en la colección `sesiones` de MongoDB y `res.clearCookie(...)` indica al cliente que retire la cookie `reservas.sid`. La cuenta en `usuarios` permanece intacta para futuros ingresos, y otras sesiones independientes (por ejemplo, en otro navegador o cliente) no se ven afectadas.

## 8. Alcance y consideraciones finales

El TP14 incorpora autenticación de usuarios, sesiones persistentes en MongoDB y protección de escrituras en web y API, manteniendo compatibilidad total con las consultas, filtros, ordenamiento, paginación y operaciones CRUD de las entregas anteriores. Quedan fuera del alcance de esta unidad los permisos por propiedad de registros, roles múltiples, protección CSRF y limitación de intentos de acceso, previstos para la Unidad 15.