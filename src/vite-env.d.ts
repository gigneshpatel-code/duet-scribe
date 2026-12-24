/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_GOOGLE_CLIENT_ID?: string;
  readonly VITE_GOOGLE_API_KEY?: string;
}

interface LaunchFileHandle {
  readonly kind: 'file' | 'directory';
  readonly name: string;
  getFile?: () => Promise<File>;
}

interface LaunchParams {
  readonly targetURL?: string;
  readonly files?: ReadonlyArray<LaunchFileHandle>;
}

interface Window {
  launchQueue?: {
    setConsumer: (consumer: (launchParams: LaunchParams) => void | Promise<void>) => void;
  };
}

declare module 'pdfjs-dist/build/pdf.worker.min.mjs?url' {
  const src: string;
  export default src;
}
