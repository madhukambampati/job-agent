declare module "saxen" {
  export class Parser {
    on(event: "openTag", read: (tag: string, attributes: () => Record<string, string>, decode: (value: string) => string) => void): void;
    on(event: "closeTag" | "text", read: (value: string) => void): void;
    on(event: "warn" | "error", read: (error: Error) => void): void;
    parse(xml: string): void;
  }
}
