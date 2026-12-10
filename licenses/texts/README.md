Licence texts for shipped packages that include no licence file of their own, or extra licences for code compiled into a package under another licence. Copied from each source repository. The build adds the file to the package's own licence texts on /licenses.
File name: the package name without `@`, with `/` as `__` (`@zxcvbn-ts/core` is `zxcvbn-ts__core.txt`).

- `zxcvbn-ts__core.txt`: from https://github.com/zxcvbn-ts/zxcvbn/blob/master/LICENSE.txt (MIT). For the planned Password generator.
- `zxing-wasm.txt`: Apache-2.0 for zxing-cpp and zxing-wasm's C++ glue, which are compiled into its .wasm files (the npm package itself is MIT). For the QR code scanner.
