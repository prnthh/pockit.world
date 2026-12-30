import type { Metadata } from "next";

export const metadata: Metadata = {
  alternates: { canonical: "https://pockit.world/milady/maker/" },
  title: "Milady Maker",
  description: "Customize and export your Pockit Milady character.",
};

export default function PockitMilady() {
  return (
    <iframe
      id="milady-editor"
      src="/milady/maker/editor.html"
      title="Milady Maker"
      className="block h-full w-full border-0"
    />
  );
}
