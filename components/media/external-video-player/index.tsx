import type { RefCallback } from "react";

import {
  PLAYER_IFRAME_ALLOW,
  PLAYER_IFRAME_SANDBOX,
} from "@/src/modules/shared/application/video/build-player-embed-source";
import {
  VIDEO_PROVIDER,
  type VideoProvider,
} from "@/src/modules/shared/domain/value-objects/video-provider";

type ExternalVideoPlayerProps = {
  className: string;
  loading?: "lazy";
  provider: VideoProvider;
  ref?: RefCallback<HTMLIFrameElement | HTMLVideoElement>;
  sourceUrl: string;
  title: string;
};

const CAPTIONS_FRAGMENT_KEY = "captions";
const WEBVTT_PATH_PATTERN = /\.vtt$/i;

/**
 * Reads an optional WebVTT URL from the MP4 link's fragment.
 * The video and caption origins must allow anonymous cross-origin playback.
 */
function resolveCaptionsUrl(videoSource: string): string | undefined {
  try {
    const videoUrl = new URL(videoSource);
    const captionValue = new URLSearchParams(videoUrl.hash.slice(1)).get(
      CAPTIONS_FRAGMENT_KEY
    );

    if (captionValue) {
      const captionUrl = new URL(captionValue);
      if (
        captionUrl.protocol === "https:" &&
        WEBVTT_PATH_PATTERN.test(captionUrl.pathname) &&
        !captionUrl.username &&
        !captionUrl.password
      ) {
        return captionUrl.href;
      }
    }
  } catch {
    // An invalid optional caption link must not prevent the video from playing.
    return undefined;
  }
  return undefined;
}

/** Renders an HTTPS MP4 with native controls or an isolated provider iframe. */
export function ExternalVideoPlayer({
  className,
  loading,
  provider,
  ref,
  sourceUrl,
  title,
}: ExternalVideoPlayerProps) {
  if (provider === VIDEO_PROVIDER.mp4) {
    const captionsUrl = resolveCaptionsUrl(sourceUrl);

    return (
      <video
        aria-label={title}
        className={className}
        controls
        crossOrigin={captionsUrl ? "anonymous" : undefined}
        playsInline
        preload="none"
        ref={ref}
        src={sourceUrl}
      >
        <track
          kind="captions"
          label={captionsUrl ? "Subtítulos" : undefined}
          src={captionsUrl}
        />
        Tu navegador no puede reproducir este video.
      </video>
    );
  }

  return (
    <iframe
      allow={PLAYER_IFRAME_ALLOW}
      allowFullScreen
      className={className}
      loading={loading}
      ref={ref}
      sandbox={PLAYER_IFRAME_SANDBOX}
      src={sourceUrl}
      title={title}
    />
  );
}
