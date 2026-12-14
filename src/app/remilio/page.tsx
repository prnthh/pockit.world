import type { Metadata } from "next";

export const metadata: Metadata = {
  alternates: { canonical: "https://pockit.world/remilio/" },
  title: "Remilio Maker",
  description: "Customize and export your Pockit Remilio character.",
};

export default function PockitRemilio() {
  return (
    <iframe
      id="remilio-editor"
      src="/remilio/editor.html"
      title="Remilio Maker"
      className="block h-full w-full border-0"
    />
  );
}
