declare module 'quotesy' {
  export function random(): { text: string; author?: string; tags?: string };
  export function parse_json(): Array<{ text: string; author?: string; tags?: string }>;
}
