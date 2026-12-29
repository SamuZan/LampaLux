/** Registra un oggetto WASM da liberare alla fine (il garbage collector non lo fa). */
export type Tieni = <T extends { delete(): void }>(oggetto: T) => T;
