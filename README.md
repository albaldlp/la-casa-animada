# La casa animada

Videojuego isométrico ambientado en una casa ilustrada y animada. Entra
por las escaleras, ponte un jersey navideño, pasea por el salón, la
cocina, la zona de TV, la habitación de juegos y el baño, chatea con
bocadillos y prueba el futbolín, el ping pong, la tele, la cocina y la
bañera.

La versión pública se aloja gratis en GitHub Pages y el multijugador usa
Supabase Realtime (Presence + Broadcast), sin servidor propio ni cuentas
para los visitantes. Mientras las constantes de Supabase de
`client/src/game/multiplayer.ts` sigan como placeholder, el juego
funciona en modo solitario con Marta, Leo y Sofía.

- Repositorio: <https://github.com/albaldlp/la-casa-animada>
- Enlace público previsto, una vez activado GitHub Pages:
  <https://albaldlp.github.io/la-casa-animada/>
- Guía de publicación y activación del multijugador:
  [`PUBLICAR.md`](PUBLICAR.md)

## Construir la versión pública

```sh
bun install
bun publicar/build-publico.mjs
```

El resultado queda en `publicar/dist/`. El workflow
`.github/workflows/publicar-en-github-pages.yml` hace lo mismo y lo
despliega en GitHub Pages en cada cambio de la rama `main`.
