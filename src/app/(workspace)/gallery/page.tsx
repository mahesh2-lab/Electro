import type { Metadata } from "next";
import { CommunityClient } from "../../../components/CommunityClient";

export const metadata: Metadata = {
  title: "Gallery — CircuitBench",
};

export default function GalleryPage() {
  return <CommunityClient />;
}
