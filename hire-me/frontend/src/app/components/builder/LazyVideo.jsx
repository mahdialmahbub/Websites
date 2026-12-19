"use client";

import { useEffect, useRef, useState } from "react";
import { preload } from "react-dom";

export default function LazyVideo({
  mp4,
  poster,
  label = "Product demo video",
  width = 1280,
  height = 720,
  className = "",
}) {
  const videoRef = useRef(null);

  const [isVisible, setIsVisible] = useState(false);
  const [shouldLoad, setShouldLoad] = useState(false);
  const [manualMode, setManualMode] = useState(false);
  const [playRequested, setPlayRequested] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  // The poster is the LCP image on this page, so request it early at high priority.
  // Keep this only if this video poster is actually the page's LCP element.
  if (poster) {
    preload(poster, {
      as: "image",
      fetchPriority: "high",
    });
  }

  // Detect reduced-motion / data-saver preferences and observe viewport visibility.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const saveData = navigator.connection?.saveData === true;
    const manualOnly = reduceMotion || saveData;

    if (manualOnly) {
      // In these modes, do not attach the MP4 until the visitor presses Play.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setManualMode(true);
    }

    // If IntersectionObserver is unavailable, the Play button still works.
    // We simply avoid automatic loading/playback in that older environment.
    if (!("IntersectionObserver" in window)) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        const inView =
          entry.isIntersecting && entry.intersectionRatio >= 0.25;

        setIsVisible(inView);

        // Normal mode: attach the video source only when it is actually visible.
        // Data-saver / reduced-motion mode waits for an explicit Play click.
        if (inView && !manualOnly) {
          setShouldLoad(true);
        }
      },
      { threshold: 0.25 },
    );

    observer.observe(video);

    return () => observer.disconnect();
  }, []);

  // Start playback only when the video is visible and playback is allowed/requested.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !shouldLoad) return;

    const shouldPlay =
      isVisible &&
      !userPaused &&
      (!manualMode || playRequested);

    if (!shouldPlay) {
      video.pause();
      return;
    }

    video.play().catch(() => {
      // Keep the Play button available if autoplay is blocked by the browser.
      setIsPlaying(false);
    });
  }, [
    shouldLoad,
    isVisible,
    manualMode,
    playRequested,
    userPaused,
    retryKey,
  ]);

  function handleTogglePlayback() {
    const video = videoRef.current;
    if (!video || !mp4) return;

    if (!video.paused) {
      video.pause();
      setUserPaused(true);
      setPlayRequested(false);
      return;
    }

    if (hasError && shouldLoad) {
      // Reload the failed media resource and rerun the playback effect.
      video.load();
      setRetryKey((current) => current + 1);
    }

    setHasError(false);
    setIsVisible(true);
    setUserPaused(false);
    setShouldLoad(true);
    setPlayRequested(true);
  }

  return (
    <div className={`relative ${className}`}>
      <video
        ref={videoRef}
        src={shouldLoad ? mp4 : undefined}
        poster={poster}
        width={width}
        height={height}
        muted
        loop
        playsInline
        preload="none"
        disablePictureInPicture
        aria-label={label}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onError={() => setHasError(true)}
        className="block h-full w-full object-cover"
      >
        Your browser does not support the video tag.
      </video>

      <button
        type="button"
        onClick={handleTogglePlayback}
        aria-label={isPlaying ? "Pause demo video" : "Play demo video"}
        aria-pressed={isPlaying}
        className="absolute bottom-3 right-3 z-10 rounded-full bg-black/75 px-4 py-2 text-sm font-medium text-white shadow-md transition hover:bg-black/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        {isPlaying ? "Pause demo" : "Play demo"}
      </button>

      {hasError && (
        <p
          role="alert"
          className="absolute inset-x-3 bottom-14 rounded-lg bg-black/75 px-3 py-2 text-center text-sm text-white"
        >
          The video could not be loaded. Please try again.
        </p>
      )}
    </div>
  );
}
