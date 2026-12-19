/**
 * Which device and browser this is, to show the right install steps.
 * iPadOS reports itself as a Mac, so a "Mac" with a touch screen is an iPad.
 * Returns { os: 'ios' | 'android' | 'windows' | 'mac' | 'other', browser: 'safari' | 'chrome' | 'edge' | 'samsung' | 'firefox' | 'other' }.
 */
export function detectPlatform(nav = typeof navigator === 'undefined' ? {} : navigator) {
  const ua = nav.userAgent ?? ''
  let os = 'other'
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && (nav.maxTouchPoints ?? 0) > 1)) os = 'ios'
  else if (/Android/i.test(ua)) os = 'android'
  else if (/Windows/i.test(ua)) os = 'windows'
  else if (/Macintosh|Mac OS X/i.test(ua)) os = 'mac'

  let browser = 'other'
  if (/SamsungBrowser/i.test(ua)) browser = 'samsung'
  else if (/EdgA?|EdgiOS/i.test(ua)) browser = 'edge'
  else if (/Firefox|FxiOS/i.test(ua)) browser = 'firefox'
  else if (/Chrome|CriOS|Chromium/i.test(ua)) browser = 'chrome'
  else if (/Safari/i.test(ua)) browser = 'safari'
  return { os, browser }
}

export const PLATFORM_LABELS = {
  android: 'Android',
  ios: 'iPhone or iPad',
  windows: 'Windows',
  mac: 'Mac',
}
