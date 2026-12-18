declare module "*.mp3" {
    const src: string;
    export default src;
}

// @types/react-dom is not installed; only createRoot is used (standalone build).
declare module "react-dom/client" {
    import type { ReactNode } from "react";
    export function createRoot(el: Element): { render(node: ReactNode): void };
}
