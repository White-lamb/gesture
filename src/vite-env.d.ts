/// <reference types="vite/client" />

declare module 'virtual:tool-routes' {
  export const toolRoutes: ReadonlyArray<{
    path: string;
    title: string;
    fullBleed: boolean;
    Page: import('react').LazyExoticComponent<import('react').ComponentType>;
  }>;
}
