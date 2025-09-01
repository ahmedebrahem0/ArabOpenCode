export type Attachment =
  | { type: 'file'; path: string; start?: number; end?: number }
  | { type: 'image'; name: string; mime: string; data: string };

export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
export const MAX_ATTACHMENTS = 10;
/** Base64 characters, about 5 MB of image data. */
export const MAX_IMAGE_CHARS = 7_000_000;

export function attachmentLabel(item: Attachment): string {
  if (item.type === 'image') return item.name;
  return item.start ? `${item.path}:${item.start}${item.end && item.end !== item.start ? `-${item.end}` : ''}` : item.path;
}
