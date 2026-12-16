import { useEffect, useState } from "react";
import { useLanguage } from "@/i18n/LanguageContext";
import { googleCalendarText } from "@/i18n/googleCalendarText";
import { googleCalendarAction } from "@/hooks/useGoogleCalendar";

const CONNECTOR_ID = "google_calendar";

/** Pop-up landing page after Google consent: forwards the one-time code, then closes. */
export default function GoogleCalendarReturn() {
  const { lang } = useLanguage();
  const T = googleCalendarText(lang as string);
  const [message, setMessage] = useState(T.returnWorking);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const notify = (type: "appUserConnectorOAuthComplete" | "appUserConnectorOAuthFailed", reason?: string, close = true) => {
      window.opener?.postMessage({ type, connectorId: CONNECTOR_ID, reason }, window.location.origin);
      if (close) window.close();
    };
    if (params.get("success") !== "true") {
      setMessage(T.returnFailed);
      notify("appUserConnectorOAuthFailed");
      return;
    }
    const code = params.get("code");
    if (!code) {
      setMessage(T.returnFailed);
      notify("appUserConnectorOAuthFailed", params.get("offline_access_allowed") === "false" ? "offline_access_disabled" : undefined, false);
      return;
    }
    googleCalendarAction({ action: "complete", code })
      .then(() => { setMessage(T.returnDone); notify("appUserConnectorOAuthComplete"); })
      .catch(() => { setMessage(T.returnFailed); notify("appUserConnectorOAuthFailed"); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main className="min-h-screen flex items-center justify-center bg-background p-6">
      <p className="text-sm text-muted-foreground text-center">{message}</p>
    </main>
  );
}
