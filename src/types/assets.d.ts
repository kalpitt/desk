// Files a tool imports to ship as they are (scripts/build.ts "file" loader): the import gives the file's URL.
// Example: `import wasmUrl from '@jsquash/webp/codec/enc/webp_enc.wasm';` then pass wasmUrl to the library.
declare module '*.wasm' {
  const url: string;
  export default url;
}
declare module '*.ttf' {
  const url: string;
  export default url;
}
declare module '*.otf' {
  const url: string;
  export default url;
}
declare module '*.woff' {
  const url: string;
  export default url;
}
declare module '*.woff2' {
  const url: string;
  export default url;
}
