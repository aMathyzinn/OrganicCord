import { useEffect, useRef, useState } from "react";
import type { AnimationItem } from "lottie-web";
import type { DiscordStickerItem } from "@/types";
import { stickerUrl, messageStickers } from "@/lib/richMessages";
import { getStickerAnimation } from "@/lib/tauri";
import "./richMessages.css";

const animationCache = new Map<string, Promise<Record<string, unknown>>>();
function loadAnimation(id: string) {
  let promise = animationCache.get(id);
  if (!promise) {
    promise = getStickerAnimation(id).catch((error) => { animationCache.delete(id); throw error; });
    animationCache.set(id, promise);
    if (animationCache.size > 32) animationCache.delete(animationCache.keys().next().value!);
  }
  return promise;
}

function freezeRaster(image: HTMLImageElement | null, canvas: HTMLCanvasElement | null): boolean {
  if (!image?.complete || !image.naturalWidth || !canvas) return false;
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d");
  if (!context) return false;
  context.drawImage(image, 0, 0);
  return true;
}

export function StickerImage({ sticker, preview = false }: { sticker: DiscordStickerItem; preview?: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const raster = useRef<HTMLImageElement>(null);
  const [visible, setVisible] = useState(false);
  const [failed, setFailed] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [rasterReady, setRasterReady] = useState(false);
  const url = stickerUrl(sticker);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { rootMargin: "100px" });
    observer.observe(element);
    const query = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    update(); query.addEventListener("change", update);
    return () => { observer.disconnect(); query.removeEventListener("change", update); };
  }, []);
  useEffect(() => { setFailed(false); setRasterReady(false); }, [sticker.id]);
  useEffect(() => {
    setRasterReady(reduced && visible && freezeRaster(raster.current, canvas.current));
  }, [reduced, visible, sticker.id]);
  useEffect(() => {
    if (sticker.format_type !== 3 || !url || !visible) return;
    let disposed = false;
    let animation: AnimationItem | undefined;
    const element = host.current?.querySelector<HTMLDivElement>("[data-lottie]");
    if (!element) return;
    Promise.all([import("lottie-web/build/player/lottie_light_canvas"), loadAnimation(sticker.id)]).then(([module, data]) => {
      if (disposed) return;
      // The light player excludes expression execution. External image assets are not loaded.
      const animationData = structuredClone(data);
      if (Array.isArray(animationData.assets)) {
        for (const asset of animationData.assets as { p?: string; u?: string }[]) {
          if (asset.p && !/^data:image\/(png|jpeg|webp);base64,/.test(asset.p)) throw new Error("Imagem externa no sticker");
          if (asset.p) asset.u = "";
        }
      }
      animation = module.default.loadAnimation({ container: element, animationData, renderer: "canvas", autoplay: !reduced, loop: !reduced });
      animation.addEventListener("data_failed", () => { if (!disposed) setFailed(true); });
      if (reduced) animation.goToAndStop(0, true);
    }).catch(() => { if (!disposed) setFailed(true); });
    return () => { disposed = true; animation?.destroy(); };
  }, [sticker.id, sticker.format_type, visible, reduced, url]);
  return <div ref={host} className={`sticker-image${preview ? " sticker-preview" : ""}`} role="img" aria-label={`Sticker: ${sticker.name}`} title={sticker.name}>
    {!url || failed ? <span className="message-component-fallback">Sticker indisponível: {sticker.name}</span> : sticker.format_type === 3 ? <div data-lottie style={{ width: "100%", height: "100%" }} /> : visible && <>
      <img ref={raster} src={url} alt="" style={{ width: "100%", height: "100%", objectFit: "contain", display: reduced && rasterReady ? "none" : "block" }} onError={() => setFailed(true)} onLoad={() => {
        if (reduced) setRasterReady(freezeRaster(raster.current, canvas.current));
      }} />
      {reduced && <canvas ref={canvas} style={{ display: rasterReady ? "block" : "none", width: "100%", height: "100%", objectFit: "contain" }} />}
    </>}
  </div>;
}

export function StickerRenderer({ message }: { message: Parameters<typeof messageStickers>[0] }) {
  const stickers = messageStickers(message);
  return stickers.length ? <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>{stickers.map((sticker) => <StickerImage key={sticker.id} sticker={sticker} />)}</div> : null;
}
