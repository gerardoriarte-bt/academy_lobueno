# Configurar el ingreso con Google · Academy LoBueno

Guía para el **encargado de TI**. Tiempo estimado: 15 a 20 minutos.

Al terminar, la plataforma tiene que permitir que las personas del grupo entren con su cuenta de
Google Workspace. Para eso hay que crear un **cliente OAuth** en Google Cloud y entregar dos datos:
el **ID de cliente** y el **secreto de cliente**.

> **Qué se pide y qué no.** La plataforma solo usa el ingreso: nombre, email y foto (`openid`, `email`,
> `profile`). No lee correos, Drive ni Calendar. Quién entra lo decide una lista de emails dentro de la
> plataforma (la «allowlist» que administra Ger), no Google.

---

## Antes de empezar

Necesitas:

- [ ] Una cuenta con permiso para **crear proyectos en Google Cloud** dentro de la organización de
      Google Workspace (rol *Project Creator*, o un proyecto ya creado donde seas *Owner* o *Editor*).
- [ ] El **dominio** de la plataforma. Ger te lo confirma.

| Entorno | Dominio (ejemplo, reemplazar) |
|---|---|
| Staging (pruebas) | `academy-staging.lobueno.com` |
| Producción | `academy.lobueno.com` |

Si van a usar los dos entornos, se crea **un cliente por entorno** (pasos 3 y 4 dos veces).

---

## Paso 1 · Crear (o elegir) el proyecto de Google Cloud

1. Entra a <https://console.cloud.google.com> con tu cuenta de trabajo.
2. En el selector de proyectos (arriba a la izquierda), toca **«Proyecto nuevo»**.
3. Completa los campos:
   - **Nombre:** `Academy LoBueno`
   - **Organización:** la del grupo (no «Sin organización»).
4. Toca **«Crear»** y, cuando termine, deja seleccionado el proyecto nuevo.

No hace falta activar facturación ni ninguna API para el ingreso con Google.

---

## Paso 2 · Pantalla de consentimiento (Google Auth Platform)

1. En el menú, ve a **«APIs y servicios» › «Pantalla de consentimiento de OAuth»**. En la consola
   nueva se llama **«Google Auth Platform» › «Branding»**.
2. Toca **«Comenzar»** si es la primera vez y completa los campos:
   - **Nombre de la aplicación:** `Academy LoBueno`
   - **Correo de asistencia:** un correo de TI o de Ger.
   - **Público (User type): `Interno`**. Es importante: así solo pueden entrar cuentas de la organización
     y Google no pide verificación ni revisión.
   - **Información de contacto del desarrollador:** un correo de TI.
3. Guarda.
4. En **«Acceso a los datos»** (o «Permisos / Scopes») **no agregues nada**. Los permisos básicos
   (`openid`, `email`, `profile`) ya vienen incluidos.

> **Si el grupo tiene varias organizaciones de Workspace** (por ejemplo, empresas con dominios
> distintos que no comparten organización), «Interno» solo deja entrar a la organización dueña del
> proyecto. En ese caso, elige **«Externo»**, deja la app en estado **«En producción»** y avísale a
> Ger: la allowlist de la plataforma sigue controlando quién entra. Con «Externo» y solo los permisos
> básicos, Google no exige verificación.

---

## Paso 3 · Crear el cliente OAuth

1. Ve a **«APIs y servicios» › «Credenciales»** (en la consola nueva: **«Google Auth Platform» ›
   «Clientes»**).
2. Toca **«Crear credenciales» › «ID de cliente de OAuth»** (o **«Crear cliente»**).
3. Completa los campos:
   - **Tipo de aplicación:** `Aplicación web`
   - **Nombre:** `Academy LoBueno · Producción` (o `· Staging`)
   - **Orígenes de JavaScript autorizados:** `https://academy.lobueno.com`
   - **URI de redireccionamiento autorizados:** `https://academy.lobueno.com/api/auth/callback/google`
4. Toca **«Crear»**.

Reemplaza `academy.lobueno.com` por el dominio real de cada entorno. La URI de redireccionamiento tiene que
ser **exacta**: con `https`, sin barra al final y con `/api/auth/callback/google`.

Al crear el cliente, Google muestra dos datos. Ese es el resultado de toda la guía:

- **ID de cliente:** termina en `.apps.googleusercontent.com`.
- **Secreto de cliente:** empieza con `GOCSPX-`.

> **El secreto es una contraseña.** No lo mandes por correo, chat, Slack ni en un documento compartido.
> El paso 4 explica cómo entregarlo de forma segura.

---

## Paso 4 · Entregar los datos de forma segura

La plataforma lee las credenciales desde **AWS Secrets Manager** (región `us-east-2`), así que nadie
más necesita verlas. Elige una de estas dos opciones.

### Opción A: lo cargas tú en AWS (recomendada)

Si tienes acceso a la cuenta de AWS del proyecto, con la AWS CLI configurada:

```bash
# 1) Busca el secreto de Google del entorno (staging o prod)
ARN=$(aws cloudformation describe-stacks --stack-name academia-prod --region us-east-2 \
  --query "Stacks[0].Outputs[?OutputKey=='SecretoGoogleArn'].OutputValue" --output text)

# 2) Guarda el ID y el secreto (reemplaza los dos valores)
aws secretsmanager put-secret-value --secret-id "$ARN" --region us-east-2 \
  --secret-string '{"client_id":"XXXX.apps.googleusercontent.com","client_secret":"GOCSPX-XXXX"}'
```

Para staging, usa `academia-staging` en lugar de `academia-prod`. Después avísale a Ger para que
reinicie el servicio.

También se puede hacer desde la consola web de AWS: **Secrets Manager** › el secreto cuya descripción
dice «Cliente OAuth de Google (prod)» › **«Recuperar el valor del secreto»** › **«Editar»**. Completa
`client_id` y `client_secret` y guarda.

### Opción B: se lo entregas a Ger

Usa un canal para contraseñas: el gestor de contraseñas de la empresa (1Password, Bitwarden u otro), o
un enlace que se borra al leerlo. Manda el **ID** y el **secreto** por separado. Ger lo carga con la
opción A.

---

## Paso 5 · Revisar las restricciones de Workspace (solo si aplica)

Si en la **Consola de administración de Google Workspace** está activo el control de acceso a apps
de terceros:

1. Ve a **admin.google.com › Seguridad › Acceso y control de datos › Controles de API ›
   «Administrar el acceso de apps de terceros»**.
2. Busca el ID de cliente del paso 3 y márcalo como **«De confianza»** (o al menos «Limitado» con
   acceso a los datos básicos).

Si no hay restricciones configuradas, este paso no hace falta.

---

## Paso 6 · Probar

Cuando Ger confirme que el servicio se reinició:

1. Abre `https://academy.lobueno.com/ingresar`.
2. Toca **«Ingresar con Google»** y elige una cuenta de trabajo **que esté en la allowlist**.
3. Deberías entrar a la plataforma. Una cuenta que no esté en la lista ve «Pide acceso a Ger», y es
   lo esperado.

### Si algo falla

| Mensaje | Qué revisar |
|---|---|
| `Error 400: redirect_uri_mismatch` | La URI del paso 3 no coincide exacta (https, dominio, sin barra final). |
| `Error 403: org_internal` | La app es «Interna» y la cuenta es de otra organización. Ver la nota del paso 2. |
| «Acceso bloqueado: el administrador no permitió esta app» | Falta el paso 5. |
| La página de ingreso no carga o da error de configuración | El secreto en AWS está vacío o con un error de formato (tiene que ser JSON con `client_id` y `client_secret`). |

---

## Mantenimiento

- **Rotar el secreto** (si se filtra o una vez al año): en el cliente OAuth, toca **«Agregar secreto»**,
  carga el nuevo con el paso 4 y, cuando Ger confirme que funciona, borra el viejo.
- **Cambiar el dominio:** agrega el nuevo origen y la nueva URI al mismo cliente antes del cambio y
  borra los viejos después.
- **Quién entra** no se maneja en Google: se maneja en la plataforma (**Admin › Acceso**).

---

## Resumen para TI

| Dato | Valor |
|---|---|
| Tipo de cliente | Aplicación web |
| Público | Interno (o Externo si son varias organizaciones de Workspace) |
| Permisos | Solo los básicos: `openid`, `email`, `profile` |
| Origen autorizado | `https://<dominio>` |
| URI de redireccionamiento | `https://<dominio>/api/auth/callback/google` |
| Dónde va el secreto | AWS Secrets Manager, `us-east-2`, output `SecretoGoogleArn` del stack |
| Formato del secreto | `{"client_id":"…","client_secret":"…"}` |
