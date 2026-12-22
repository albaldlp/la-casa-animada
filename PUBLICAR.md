# Publicar «La casa» gratis y con multijugador

La casa se publica con dos servicios gratuitos, sin servidor propio:

- **GitHub Pages** aloja el juego como sitio estático. Es gratis, no se
  duerme y el enlace se puede compartir con quien quieras.
- **Supabase Realtime** hace el multijugador: Presence (quién está en
  casa) + Broadcast (movimiento, chat y vestuario) en un único canal
  público llamado `la-casa`. **No hay tablas ni se guarda nada de los
  visitantes**: cada persona entra con su nombre y su jersey, sin cuentas
  ni registro, y al salir desaparece.

Render queda descartado para esto: su plan gratuito duerme el servicio
tras unos 15 minutos sin tráfico y tarda alrededor de un minuto en
despertar, justo lo que no quieres cuando alguien entra a jugar.

## 1. Crear el proyecto de Supabase (una sola vez)

1. En [supabase.com](https://supabase.com) crea un proyecto nuevo con el
   plan gratuito (la región más cercana a tus jugadores, p. ej. EU West).
2. No crees tablas ni políticas: el juego no las necesita. Solo asegúrate
   de no haber desactivado el acceso público a Realtime en los ajustes
   del proyecto.
3. Ve a **Project Settings → API** y copia dos valores:
   - **Project URL** (algo como `https://abcdefgh.supabase.co`)
   - La clave **publicable** (`sb_publishable_…`) o, en proyectos
     antiguos, la clave **anon** pública.
4. Pega esos dos valores en `client/src/game/multiplayer.ts`, en las
   constantes `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY` del principio
   del archivo (están marcadas con ★★★).

> La clave publicable/anon está pensada para viajar en el navegador: es
> segura publicarla en GitHub. **Nunca** pegues ni compartas la clave
> `service_role` / `sb_secret_…`: es secreta, y el juego la rechaza si
> alguien la pone por error.

Para probar sin tocar el código, también puedes añadir los valores a la
URL del juego: `?supabaseUrl=https://…supabase.co&supabaseKey=sb_publishable_…`
(el juego pedirá confirmación antes de conectar a un proyecto indicado
por URL, para que un enlace manipulado no desvíe nombres ni chats a un
servidor ajeno).

## 2. Subir el juego a GitHub y activar Pages

El repositorio público de destino ya está creado:
[`albaldlp/la-casa-animada`](https://github.com/albaldlp/la-casa-animada)
(rama `main`). Cuando Pages esté activado, el enlace público será
<https://albaldlp.github.io/la-casa-animada/>.

1. Sube el contenido de esta carpeta a ese repositorio, incluyendo
   `client/`, `publicar/`, `.github/workflows/` y este `PUBLICAR.md`.
   No hace falta subir `node_modules/`, `app.db` ni las carpetas
   `.space-build*` (el `.gitignore` ya los excluye).
2. Comprueba que están los dos archivos binarios del fondo de la casa:
   `client/src/assets/casa.mp4` y `client/src/assets/casa-poster.jpg`.
   Sin ellos el workflow se detiene con un aviso, porque el juego no
   puede construirse sin el vídeo ni el póster. Si faltan, súbelos desde
   GitHub con **Add file → Upload files** dentro de
   `client/src/assets/` y confirma el commit en `main`.
3. En el repositorio: **Settings → Pages → Build and deployment →
   Source: GitHub Actions**.
4. Cada vez que subas cambios a la rama `main`, el workflow
   `.github/workflows/publicar-en-github-pages.yml` construye el juego y
   lo despliega en <https://albaldlp.github.io/la-casa-animada/>. Si la
   primera ejecución fue anterior a activar Pages o a subir los assets,
   vuelve a lanzarla en **Actions → Publicar La casa en GitHub Pages →
   Run workflow**.

Ese enlace es el que compartes: quien lo abra elige nombre y jersey, y
aparece paseando por la casa con quien esté conectado. Mientras las
constantes de Supabase sigan como placeholder, el enlace funciona en
modo solitario con Marta, Leo y Sofía.

## 3. Probar el multijugador sin Supabase

Abre el juego en dos pestañas del mismo navegador añadiendo
`?simulado=1` a la URL en ambas. Cada pestaña es un jugador distinto
(transporte local entre pestañas): deberías verte entrar, moverte,
chatear y cambiarte el jersey en la otra pestaña. La píldora de arriba a
la derecha dirá «Prueba local · 2 en casa».

Sin claves de Supabase, sin conexión o si la casa está llena, el juego
sigue funcionando en solitario con Marta, Leo y Sofía, y la píldora lo
indica («En solitario», «Reconectando…», «Casa llena»).

## Límites gratuitos y cómo los respeta el juego

Supabase gratuito permite unas 200 conexiones simultáneas, 100 mensajes
por segundo y 2 millones de mensajes al mes. El juego está pensado para
quedar muy por debajo:

- La posición se envía como máximo ~10 veces por segundo, solo cuando el
  personaje se mueve o cambia de dirección, con un latido lento en
  reposo. Si hay mucha gente en casa, la frecuencia baja sola.
- Hay un tope blando de **50 jugadores simultáneos**; quien llegue
  después juega en solitario con un aviso amable.
- El chat tiene límite de longitud y de frecuencia por jugador, y los
  nombres y mensajes se limpian antes de mostrarse. Las posiciones
  recibidas se validan contra el mapa transitable.

Si el proyecto gratuito de Supabase pasa mucho tiempo sin uso puede
quedar pausado; se reactiva desde su panel en un momento. Con uso
regular no hay que tocar nada ni pagar nada.

## Actualizar el juego

Los cambios se hacen en el código (`client/src/…`), se suben a GitHub y
Pages se redespliega solo. El perfil de cada jugador (nombre, jersey,
récords) se guarda en su propio navegador con `localStorage`, así que
nadie pierde su personaje al actualizar.
