// Deployment config.
// true:  the app is served by server/server.js, so the sync API is on the same origin.
// false: static hosting (GitHub Pages). The app runs local-only until a sync server URL
//        is set in Settings. The Pages workflow rewrites this line at deploy time.
export const SAME_ORIGIN_API = true;
