import { Component, type ErrorInfo, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { getStoredLang } from "@/i18n/LanguageContext";
import { CRASH_TEXT } from "@/i18n/crashText";

type Props = { resetKey: string; children: ReactNode };

/** Messages written by the browser itself; messages thrown by app code may carry user data and are left out. */
const ENGINE_ERRORS = new Set(["NotFoundError", "HierarchyRequestError", "TypeError", "RangeError", "ReferenceError"]);

/** Address without ids, tokens or query: /book/3f9a… → /book/:id */
export function routePattern(pathname: string): string {
  return pathname
    .split("/")
    .map((part, i, all) =>
      /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(part) || /^[0-9a-f]{16,}$/i.test(part) || /\d{4,}/.test(part) ||
      (i > 1 && ["book", "group", "therapist", "agreement", "a", "confirm"].includes(all[1])) ? ":id" : part)
    .join("/");
}

const mask = (text: string) =>
  text.replace(/[^\s@]+@[^\s@]+/g, "<email>").replace(/\d{4,}/g, "<n>").slice(0, 200);

/** What failed and where, with nothing a person typed or stored: no names, contacts, notes or amounts. */
export function crashReport(error: unknown, info: Pick<ErrorInfo, "componentStack"> | undefined, pathname: string) {
  const e = error as { name?: string; message?: string; stack?: string } | null;
  const name = e?.name || "Error";
  const frames = (e?.stack || "").split("\n").filter((l) => /^\s*at |@/.test(l)).slice(0, 8)
    .map((l) => l.trim().replace(/https?:\/\/[^/\s)]+/g, "").replace(/\?[^:)\s]*/g, ""));
  const components = (info?.componentStack || "").split("\n").map((l) => l.trim().match(/^at ([A-Za-z_$][\w$.]*)/)?.[1])
    .filter((c): c is string => !!c && /^[A-Z]/.test(c)).slice(0, 10);
  return {
    route: routePattern(pathname),
    error: name,
    message: ENGINE_ERRORS.has(name) ? mask(String(e?.message || "")) : undefined,
    components,
    stack: frames,
  };
}
type State = { failed: boolean };

/** Last line of defence: a screen that fails to draw shows a recoverable message, never a blank page. */
class Boundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    // Stays in the browser console (and the app's existing error capture); nothing new is sent anywhere.
    console.error("screen_failed", JSON.stringify(crashReport(error, info, this.props.resetKey)));
  }

  componentDidUpdate(prev: Props) {
    if (this.state.failed && prev.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const text = CRASH_TEXT[getStoredLang()] ?? CRASH_TEXT.en;
    return (
      <div role="alert" translate="no" className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-center shadow-sm">
          <h1 className="text-lg font-semibold text-foreground">{text.title}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{text.body}</p>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Button onClick={() => this.setState({ failed: false })}>{text.retry}</Button>
            <Button variant="outline" onClick={() => window.location.reload()}>{text.reload}</Button>
          </div>
        </div>
      </div>
    );
  }
}

export function AppErrorBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return <Boundary resetKey={pathname}>{children}</Boundary>;
}

/** Around the whole app: also covers shared parts outside the pages (messages, cookie banner, help, sign-in state). */
export function RootErrorBoundary({ children }: { children: ReactNode }) {
  return <Boundary resetKey={typeof window === "undefined" ? "/" : window.location.pathname}>{children}</Boundary>;
}
