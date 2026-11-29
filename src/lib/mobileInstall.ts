export function isMobileDevice(userAgent: string, touchPoints: number): boolean {
  return /Android|iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && touchPoints > 1);
}

export function isAppleMobile(userAgent: string, touchPoints: number): boolean {
  return /iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && touchPoints > 1);
}

export function canOfferInstall(path: string): boolean {
  return !/^\/(book|group|therapist|agreement|confirm-session|checkout|purchase-success|demo|privacy|terms|cookie-policy|refund-policy|reset-password|~oauth|\.lovable)(\/|$)/.test(path);
}