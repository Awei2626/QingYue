// The packaged reader uses the same origin across upgrades, independent of WebView version.
export const androidHost=location.hostname==="appassets.androidplatform.net" ||
  (location.hostname==="127.0.0.1" && /Android.*; wv\)/.test(navigator.userAgent));
