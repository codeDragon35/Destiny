import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Destiny",
    short_name: "Destiny",
    description: "Discover, plan, experience and remember your journey.",
    start_url: "/trips",
    display: "standalone",
    background_color: "#FFFFFF",
    theme_color: "#123F7A",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
