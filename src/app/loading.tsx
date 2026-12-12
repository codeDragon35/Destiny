import PlaneLoader from "@/components/PlaneLoader";

/** Shown while any page renders: places, photos and routes are fetched on the server. */
export default function Loading() {
  return <PlaneLoader label="On our way…" />;
}
