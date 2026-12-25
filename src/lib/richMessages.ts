import type { Attachment, DiscordComponentMedia, DiscordMessage, DiscordMessageComponent, DiscordStickerItem } from "@/types";

export const IS_COMPONENTS_V2 = 1 << 15;
export const isComponentsV2 = (message: Pick<DiscordMessage, "flags">) => Boolean((message.flags ?? 0) & IS_COMPONENTS_V2);

export function componentText(components: DiscordMessageComponent[] = [], depth = 0, hideSpoilers = false): string {
  if (depth > 12) return "";
  return components.slice(0, 40).flatMap((component) => component.spoiler && hideSpoilers ? ["[Spoiler]"] : [
    component.type === 10 ? component.content ?? "" : "",
    componentText(component.components, depth + 1, hideSpoilers),
  ]).filter(Boolean).join("\n");
}

export function messageStickers(message: Pick<DiscordMessage, "sticker_items" | "stickers">): DiscordStickerItem[] {
  return message.sticker_items?.length ? message.sticker_items : message.stickers ?? [];
}

export function messageText(message: DiscordMessage): string {
  return isComponentsV2(message) ? componentText(message.components) : message.content || componentText(message.components);
}

export function messageSummary(message: DiscordMessage): string {
  const text = isComponentsV2(message) ? componentText(message.components, 0, true) : message.content || componentText(message.components, 0, true);
  if (text.trim()) return text;
  const stickers = messageStickers(message);
  if (stickers.length) return `[Sticker: ${stickers.map((sticker) => sticker.name).join(", ")}]`;
  if (message.components?.length) return "[Mensagem com componentes]";
  if (message.attachments?.length) return "[Anexo]";
  if (message.embeds?.length) return message.embeds[0].title || message.embeds[0].description || "[Embed]";
  if (message.poll) return "[Enquete]";
  return "[Mensagem sem texto]";
}

export function safeMediaUrl(value?: string): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : undefined;
  } catch { return undefined; }
}

export function resolveComponentMedia(media: DiscordComponentMedia | undefined, attachments: Attachment[] = []): DiscordComponentMedia | undefined {
  if (!media) return undefined;
  const filename = media.url.startsWith("attachment://") ? media.url.slice(13) : undefined;
  const attachment = attachments.find((item) => item.id === media.attachment_id || (filename !== undefined && item.filename === filename));
  const proxy = safeMediaUrl(attachment?.proxy_url) ?? safeMediaUrl(media.proxy_url);
  const url = safeMediaUrl(attachment?.url) ?? safeMediaUrl(media.url) ?? proxy;
  return url ? { ...media, ...attachment, url, proxy_url: proxy } : undefined;
}

export function stickerUrl(sticker: DiscordStickerItem): string | undefined {
  if (!/^\d{1,20}$/.test(sticker.id)) return undefined;
  if (sticker.format_type === 1 || sticker.format_type === 2) return `https://cdn.discordapp.com/stickers/${sticker.id}.png`;
  if (sticker.format_type === 3) return `https://cdn.discordapp.com/stickers/${sticker.id}.json`;
  if (sticker.format_type === 4) return `https://media.discordapp.net/stickers/${sticker.id}.gif`;
  return undefined;
}
