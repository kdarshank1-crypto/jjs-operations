import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/", name: "JJS Operations", short_name: "JJS Operations", description: "Cleaning & Facility Management",
    start_url: "/", scope: "/", display: "standalone", background_color: "#faf8f4", theme_color: "#171c26",
    icons: [
      { src: "/brand/app-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/brand/app-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  };
}
