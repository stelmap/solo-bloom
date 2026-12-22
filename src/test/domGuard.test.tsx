import { describe, it, expect, vi, beforeAll } from "vitest";
import { useState } from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { installDomGuard } from "@/lib/domGuard";
import { AppErrorBoundary, RootErrorBoundary, crashReport, routePattern } from "@/components/AppErrorBoundary";
import { signInReturn } from "@/pages/Index";

/** What a browser's page translation does: each text node becomes <font><font>text</font></font>. */
function translatePage(root: HTMLElement, keepOriginal: boolean) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);
  for (const text of nodes) {
    const outer = document.createElement("font");
    const inner = document.createElement("font");
    outer.appendChild(inner);
    text.parentNode!.replaceChild(outer, text);
    if (keepOriginal) inner.appendChild(text);
    else inner.textContent = text.nodeValue;
  }
}

function SaveFlow() {
  const [saved, setSaved] = useState(false);
  return (
    <div data-testid="screen">
      {!saved && "Створити сесію"}
      {saved && <span>Запис створено</span>}
      <button onClick={() => setSaved(true)}>save</button>
    </div>
  );
}

describe("page translation does not blank the app (P0 white screen)", () => {
  beforeAll(() => installDomGuard());

  for (const keepOriginal of [true, false]) {
    it(`a save after translation keeps the screen rendered (original text ${keepOriginal ? "moved" : "replaced"})`, async () => {
      const errors = vi.spyOn(console, "error").mockImplementation(() => {});
      render(<SaveFlow />);
      translatePage(screen.getByTestId("screen"), keepOriginal);
      await Promise.resolve();
      fireEvent.click(screen.getByRole("button"));
      expect(screen.getByTestId("screen")).toBeInTheDocument();
      expect(screen.getByText("Запис створено")).toBeInTheDocument();
      expect(screen.queryByText("Створити сесію")).toBeNull();
      expect(errors).not.toHaveBeenCalled();
      errors.mockRestore();
    });
  }

  it("a value that changes after translation shows the new value, once, in its place", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const Counter = () => {
      const [n, setN] = useState(4);
      return <p data-testid="line">Запити: {n} <button onClick={() => setN(5)}>more</button></p>;
    };
    render(<Counter />);
    translatePage(screen.getByTestId("line"), false);
    fireEvent.click(screen.getByRole("button"));
    expect(screen.getByTestId("line").textContent).toBe("Запити: 5 more");
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it("text inserted next to translated text lands in the right order", () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const Row = () => {
      const [badge, setBadge] = useState(false);
      return <p data-testid="row">{badge && <b>Нове </b>}Клієнт <button onClick={() => setBadge(true)}>mark</button></p>;
    };
    render(<Row />);
    translatePage(screen.getByTestId("row"), false);
    fireEvent.click(screen.getByRole("button"));
    expect(screen.getByTestId("row").textContent).toBe("Нове Клієнт mark");
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it("untouched nodes behave exactly as before", () => {
    const parent = document.createElement("div");
    const a = document.createElement("i");
    const b = document.createElement("b");
    parent.appendChild(b);
    parent.insertBefore(a, b);
    expect(Array.from(parent.childNodes)).toEqual([a, b]);
    parent.removeChild(a);
    expect(Array.from(parent.childNodes)).toEqual([b]);
  });
});

describe("a screen that fails to draw shows a recoverable message", () => {
  it("shows the localized message instead of nothing and recovers on retry", () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    localStorage.setItem("app_lang", "uk");
    let broken = true;
    const Screen = () => { if (broken) throw new Error("client name must not be logged"); return <p>Календар</p>; };
    render(<MemoryRouter><AppErrorBoundary><Screen /></AppErrorBoundary></MemoryRouter>);
    expect(screen.getByRole("alert")).toHaveTextContent("Цей екран не вдалося показати");
    const ours = errors.mock.calls.filter((c) => c[0] === "screen_failed");
    expect(ours).toHaveLength(1);
    const report = JSON.parse(ours[0][1] as string);
    expect(report).toMatchObject({ route: "/", error: "Error" });
    expect(report.components).toContain("Screen");
    expect(ours[0][1]).not.toContain("client name");
    broken = false;
    fireEvent.click(screen.getByRole("button", { name: "Спробувати ще раз" }));
    expect(screen.getByText("Календар")).toBeInTheDocument();
    errors.mockRestore();
  });
});

describe("crash diagnostics carry no personal data", () => {
  it("addresses lose ids and tokens", () => {
    expect(routePattern("/clients/3f2b8c1e-1a2b-4c3d-8e9f-0123456789ab")).toBe("/clients/:id");
    expect(routePattern("/book/57cbbdbd7f02a40902468adde4d49045")).toBe("/book/:id");
    expect(routePattern("/therapist/olena-kovalenko")).toBe("/therapist/:id");
    expect(routePattern("/booking-inbox")).toBe("/booking-inbox");
  });

  it("keeps browser-written messages with contacts and numbers masked, and drops app-written ones", () => {
    const dom = Object.assign(new Error("Failed to execute 'removeChild' on 'Node'"), { name: "NotFoundError" });
    expect(crashReport(dom, undefined, "/calendar").message).toContain("removeChild");
    const typed = new TypeError("anna@example.com has 380501234567 (reading 'x')");
    expect(crashReport(typed, undefined, "/clients").message).toBe("<email> has <n> (reading 'x')");
    expect(crashReport(new Error("Анна Петренко"), undefined, "/clients").message).toBeUndefined();
  });
});

describe("no empty page outside the screens themselves", () => {
  it("a failing shared part (outside the pages) shows the recoverable message", () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const SharedPart = () => { throw new Error("boom"); };
    render(<RootErrorBoundary><SharedPart /></RootErrorBoundary>);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    errors.mockRestore();
  });

  it("a refused or cancelled sign-in return is recognised as failed, a normal one as pending", () => {
    expect(signInReturn("#error=access_denied&error_description=User+cancelled", "")).toBe("failed");
    expect(signInReturn("", "?error=server_error")).toBe("failed");
    expect(signInReturn("#access_token=abc&refresh_token=def", "")).toBe("pending");
    expect(signInReturn("", "?code=123")).toBe("pending");
    expect(signInReturn("", "?lang=uk&promocode=SPRING")).toBeNull();
    expect(signInReturn("#pricing", "")).toBeNull();
  });
});
