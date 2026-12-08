"use client";

import { useEffect } from "react";
import { registerWebMcpTools, type ModelContextLike } from "@/lib/webmcp";

/** Offers the read-only tools in lib/webmcp.ts to a browser agent. Renders nothing. */
export default function WebMcpTools() {
  useEffect(() => {
    // `document.modelContext` is the current name; Chrome's earlier trial builds used `navigator`.
    const context =
      (document as unknown as { modelContext?: ModelContextLike }).modelContext ??
      (navigator as unknown as { modelContext?: ModelContextLike }).modelContext;
    return registerWebMcpTools(context, (url, init) => fetch(url, init));
  }, []);
  return null;
}
