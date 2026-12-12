import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Casa Clara",
    short_name: "Casa Clara",
    description: "Finanças do casal, num lugar só.",
    start_url: "/inicio",
    scope: "/",
    display: "standalone",
    background_color: "#1A1614",
    theme_color: "#1A1614",
    lang: "pt-BR",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
