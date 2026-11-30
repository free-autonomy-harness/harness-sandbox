/// <reference types="vite/client" />

interface ImportMetaEnv {
  VITE_API_URL?: string;
  VITE_DEFAULT_MODEL?: string;
}

interface ImportMeta {
  env: ImportMetaEnv;
}
