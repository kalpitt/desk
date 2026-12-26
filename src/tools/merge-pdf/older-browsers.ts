// Promise.withResolvers, which pdf.js uses and Safari 16.4 to 17.3, Chrome 111 to 118 and Firefox 115 lack. Its own
// "legacy" build brings along everything newer, but expects this. Imported before pdf.js.
interface Resolvers {
  promise: Promise<unknown>;
  resolve: (value: unknown) => void;
  reject: (reason?: unknown) => void;
}

(Promise as { withResolvers?: () => Resolvers }).withResolvers ??= () => {
  const r = {} as Resolvers;
  r.promise = new Promise((resolve, reject) => Object.assign(r, { resolve, reject }));
  return r;
};
export {};
