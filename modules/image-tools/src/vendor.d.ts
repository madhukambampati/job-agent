declare module "utif" {
  interface IFD {
    width: number;
    height: number;
    [tag: string]: unknown;
  }
  const UTIF: {
    decode(buf: ArrayBuffer): IFD[];
    decodeImage(buf: ArrayBuffer, ifd: IFD): void;
    toRGBA8(ifd: IFD): Uint8Array;
    encodeImage(rgba: ArrayBuffer | Uint8Array, w: number, h: number, metadata?: Record<string, unknown>): ArrayBuffer;
  };
  export default UTIF;
}
declare module "@jsquash/webp/codec/enc/webp_enc.wasm?url" {
  const url: string;
  export default url;
}
