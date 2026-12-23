// Fundo escurecido atrás da conferência: qualquer clique nele recolhe.
addEventListener("contextmenu", (e) => e.preventDefault());
addEventListener("mouseup", () => window.overlay?.send("outside"));
