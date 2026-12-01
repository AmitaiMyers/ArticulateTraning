// Platform facts the app adapts to.

// iPadOS reports itself as a Mac, so also check for touch support.
export const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

// Running as an installed app (Home Screen) rather than in a browser tab.
export const isStandalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

// iOS gives the microphone and audio playback to one user at a time: while speech recognition
// listens, recording, level metering, and playing sounds can silence or break it.
export const micIsExclusive = isIOS;
