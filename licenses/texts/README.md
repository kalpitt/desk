Licence texts for shipped packages that include no licence file of their own, or extra licences for code compiled into a package under another licence. Copied from each source repository. The build adds the file to the package's own licence texts on /licenses.
File name: the package name without `@`, with `/` as `__` (`@scope/name` is `scope__name.txt`).

- `zxing-wasm.txt`: Apache-2.0 for zxing-cpp and zxing-wasm's C++ glue, which are compiled into its .wasm files (the npm package itself is MIT). For the QR code scanner.
- `pdfjs-dist.txt`: MIT for core-js, which is compiled into the "legacy" build of pdf.js. That build runs in older browsers.
