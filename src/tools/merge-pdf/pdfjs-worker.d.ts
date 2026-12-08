// pdf.js ships no types for its worker build. Only this export is used.
declare module 'pdfjs-dist/build/pdf.worker.mjs' {
  export const WorkerMessageHandler: unknown;
}
