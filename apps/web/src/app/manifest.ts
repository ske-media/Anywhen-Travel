import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Anywhen",
    short_name: "Anywhen",
    start_url: "/app",
    display: "standalone",
    background_color: "#0a0c08",
    theme_color: "#0a0c08",
    lang: "fr",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
