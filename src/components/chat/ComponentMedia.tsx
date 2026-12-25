import { useState, type ReactNode } from "react";
import type { DiscordComponentMedia, DiscordMessage } from "@/types";
import { resolveComponentMedia } from "@/lib/richMessages";
import { useExternalLinkStore } from "@/stores/externalLinkStore";
import { useNavigationStore } from "@/stores/navigationStore";
import { MediaPreview } from "./MediaPreview";

export function ComponentSpoiler({ hidden, children }: { hidden?: boolean; children: ReactNode }) {
  const [revealed, setRevealed] = useState(false);
  if (hidden && !revealed) return <button className="message-component-spoiler" onClick={() => setRevealed(true)}>Mostrar spoiler</button>;
  return <>{children}</>;
}

export function ComponentMedia({ media, message, description, file, name, thumbnail }: {
  media?: DiscordComponentMedia; message: DiscordMessage; description?: string; file?: boolean; name?: string; thumbnail?: boolean;
}) {
  const [failedUrl, setFailedUrl] = useState<string>();
  const resolved = resolveComponentMedia(media, message.attachments);
  if (!resolved || failedUrl === resolved.url) return <span role="status" className="message-component-fallback">{description || name || "Mídia indisponível"}</span>;
  if (file) return <button className="message-component-file" onClick={() => useExternalLinkStore.getState().openExternalLink(resolved.url)}>Baixar {name || "arquivo"}</button>;
  if (resolved.content_type?.startsWith("video/")) return <video controls preload="metadata" src={resolved.url} aria-label={description || "Vídeo"} onError={() => setFailedUrl(resolved.url)} className="message-component-media" />;
  return <button className={thumbnail ? "message-component-thumbnail" : "message-component-image"} aria-label={`Ampliar ${description || "imagem"}`} onClick={() => useNavigationStore.getState().setFocusedImage(resolved.url)}>
    <MediaPreview src={resolved.url} proxyUrl={resolved.proxy_url} previewWidth={thumbnail ? 80 : 540} previewHeight={thumbnail ? 80 : 360} alt={description || "Imagem"} onError={() => setFailedUrl(resolved.url)} className="message-component-media" style={resolved.width && resolved.height ? { aspectRatio: `${resolved.width}/${resolved.height}` } : undefined} />
  </button>;
}
