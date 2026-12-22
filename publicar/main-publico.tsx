// Entrada del juego como sitio estático público (GitHub Pages).
// Es el mismo juego que en Muse, pero sin depender de su backend:
// el perfil vive en localStorage y el multijugador en Supabase Realtime.
// La entrada de Muse sigue siendo client/src/main.tsx; esta solo la usa
// publicar/build-publico.mjs. Ver PUBLICAR.md.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "../client/src/App";
import "../client/src/theme.css";

const rootEl = document.querySelector<HTMLElement>("[data-la-casa-root]");
if (!rootEl) {
  throw new Error("missing la-casa root element");
}

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
});

createRoot(rootEl).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <div className="hatch-space-root" data-hatch-space-root="">
        <App />
      </div>
    </QueryClientProvider>
  </StrictMode>,
);
