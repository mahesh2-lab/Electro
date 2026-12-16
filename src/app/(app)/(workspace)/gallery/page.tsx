import type { Metadata } from "next";
import { CommunityClient } from "../../../../components/CommunityClient";

export const metadata: Metadata = {
  title: "Gallery — Cirkit",
};

export default function GalleryPage() {
  return <CommunityClient />;
}
