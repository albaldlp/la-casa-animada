// Sustituto mínimo de @hatch/space-sdk/client para la versión pública
// estática (GitHub Pages). En Muse, api.ts habla con el servidor del
// Space; en público no hay servidor: cada acción falla de inmediato y el
// juego usa el perfil de localStorage. Solo lo usa build-publico.mjs.
export function createActionClient() {
  return new Proxy(
    {},
    {
      get:
        () =>
        async (): Promise<never> => {
          throw new Error("Sin servidor: versión pública estática");
        },
    },
  );
}

export function setFailureNoticeText(): void {
  // Sin avisos del SDK en la versión pública.
}

export const spaceQueryClient = undefined;
