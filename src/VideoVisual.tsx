import { useEffect, useMemo, useRef, useState } from "react";
import type { SlideElement } from "./types";
import type { DeferredVideo } from "./video";
import { stillImageSource } from "./gif-preview";

export function VideoVisual({
  element: e,
  playing = false,
  deferredVideo,
}: {
  element: SlideElement;
  playing?: boolean;
  deferredVideo?: DeferredVideo;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [deferred, setDeferred] = useState<{ video: DeferredVideo; url?: string }>();
  const posterSource = deferredVideo ? e.src : e.poster;
  const poster = useMemo(() => stillImageSource(posterSource), [posterSource]);
  const loaded = deferred?.video === deferredVideo ? deferred : undefined;
  const source = deferredVideo ? loaded?.url : e.src;
  const autoPlay = deferredVideo?.autoPlay ?? e.autoPlay;
  useEffect(() => {
    if (!playing || !deferredVideo) return;
    const controller = new AbortController();
    let url: string | undefined;
    const load = async () => {
      // StrictMode can immediately clean up a mount before any read is needed.
      await Promise.resolve();
      if (controller.signal.aborted) return;
      const blob = await deferredVideo.load(controller.signal);
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(blob);
      setDeferred({ video: deferredVideo, url });
    };
    void load().catch(() => {
      if (!controller.signal.aborted) setDeferred({ video: deferredVideo });
    });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [deferredVideo, playing]);
  useEffect(() => {
    const video = ref.current;
    if (!video || !source) return;
    setError(false);
    setBlocked(false);
    if (playing && autoPlay !== false)
      void video.play().catch(() => setBlocked(true));
    else video.pause();
    return () => video.pause();
  }, [playing, source, autoPlay]);
  if (!playing || (deferredVideo && !loaded))
    return (
      <img
        className="element-image"
        src={poster}
        alt={e.alt || "동영상"}
        draggable={false}
        style={{ transform: `scale(${e.flipH ? -1 : 1},${e.flipV ? -1 : 1})` }}
      />
    );
  return (
    <div
      className="video-visual"
      style={{ width: "100%", height: "100%", position: "relative" }}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      <video
        ref={ref}
        src={source}
        poster={poster}
        loop={(deferredVideo?.loop ?? e.loop) !== false}
        muted={(deferredVideo?.muted ?? e.muted) !== false}
        playsInline
        controls
        preload="auto"
        aria-label={e.alt || "동영상"}
        onError={() => setError(true)}
        onPlay={() => setBlocked(false)}
        style={{
          display: "block",
          width: "100%",
          height: "100%",
          objectFit: "fill",
          pointerEvents: "auto",
          transform: `scale(${e.flipH ? -1 : 1},${e.flipV ? -1 : 1})`,
        }}
      />
      {error || (loaded && !source) ? (
        <span
          role="alert"
          style={{
            position: "absolute",
            inset: 0,
            background: "#151515",
            color: "white",
            padding: 16,
          }}
        >
          동영상을 재생할 수 없습니다. H.264 MP4 또는 VP8/VP9 WebM으로 변환해
          주세요.
        </span>
      ) : (
        blocked && (
          <button
            style={{
              position: "absolute",
              left: "35%",
              top: "40%",
              pointerEvents: "auto",
            }}
            onClick={() =>
              void ref.current?.play().catch(() => setBlocked(true))
            }
          >
            동영상 재생
          </button>
        )
      )}
    </div>
  );
}
