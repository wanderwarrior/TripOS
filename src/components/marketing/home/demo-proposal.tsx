"use client";

// The real proposal renderer, scaled into the demo's phone. Loaded on demand by
// try-demo.tsx: it brings the proposal templates, the destination photo list and
// framer-motion, which nothing else on the home page needs at first load.

import { type ComponentProps } from "react";
import { PreviewRenderer } from "@/components/preview-renderer";
import { Scaled } from "@/components/proposals/template-gallery";

export function DemoProposal(props: ComponentProps<typeof PreviewRenderer>) {
  return (
    <Scaled width={390}>
      <PreviewRenderer {...props} />
    </Scaled>
  );
}
