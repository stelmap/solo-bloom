import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Download, Share } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { BrandName } from "@/components/BrandName";
import { useLanguage } from "@/i18n/LanguageContext";
import { mobileInstallText } from "@/i18n/mobileInstallText";
import { canOfferInstall, isAppleMobile, isMobileDevice } from "@/lib/mobileInstall";
import { getConsent, onConsentChange } from "@/lib/consent";

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISSED = "solo_mobile_install_dismissed";

export function MobileInstallPrompt() {
  const { lang } = useLanguage();
  const { pathname } = useLocation();
  const text = mobileInstallText[lang];
  const [open, setOpen] = useState(false);
  const [apple, setApple] = useState(false);
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [privacyReady, setPrivacyReady] = useState(false);

  useEffect(() => {
    setPrivacyReady(getConsent() !== null);
    return onConsentChange((consent) => setPrivacyReady(consent !== null));
  }, []);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)");
    const installed = () => standalone.matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const dismissed = () => { try { return sessionStorage.getItem(DISMISSED) === "1"; } catch { return false; } };
    const mobile = isMobileDevice(navigator.userAgent, navigator.maxTouchPoints);
    setApple(isAppleMobile(navigator.userAgent, navigator.maxTouchPoints));
    if (mobile && canOfferInstall(pathname) && !installed() && !dismissed()) setOpen(true);
    const onPrompt = (event: Event) => {
      if (!mobile || installed()) return;
      event.preventDefault();
      setInstallEvent(event as InstallEvent);
      if (canOfferInstall(pathname) && !dismissed()) setOpen(true);
    };
    const onInstalled = () => { setOpen(false); setInstallEvent(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    standalone.addEventListener("change", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      standalone.removeEventListener("change", onInstalled);
    };
  }, [pathname]);

  function dismiss() {
    setOpen(false);
    try { sessionStorage.setItem(DISMISSED, "1"); } catch { /* Storage may be blocked. */ }
  }

  async function install() {
    if (!installEvent) return;
    setBusy(true);
    setError(false);
    try {
      await installEvent.prompt();
      await installEvent.userChoice;
      dismiss();
    } catch { setError(true); }
    finally { setInstallEvent(null); setBusy(false); }
  }

  return (
    <Dialog open={open && privacyReady && canOfferInstall(pathname)} onOpenChange={(value) => { if (!value) dismiss(); }}>
      <DialogContent className="max-w-sm [&>button]:hidden">
        <div className="flex items-center gap-3">
          <img src="/favicon-192.png" alt="" width={48} height={48} className="rounded-lg" />
          <BrandName className="text-xl font-semibold text-foreground" />
        </div>
        <DialogTitle className="leading-snug tracking-normal">{text.title}</DialogTitle>
        <DialogDescription>{text.ready}</DialogDescription>
        {!installEvent && <p className="flex gap-3 text-sm text-foreground leading-relaxed"><Share className="h-5 w-5 shrink-0 text-primary" />{apple ? text.apple : text.android}</p>}
        {error && <p role="alert" className="text-sm text-destructive">{text.error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={dismiss} disabled={busy}>{text.later}</Button>
          {installEvent && <Button onClick={install} disabled={busy}><Download />{text.install}</Button>}
        </div>
      </DialogContent>
    </Dialog>
  );
}