import asyncio, json, os, re, urllib.request, urllib.error, datetime as dt
from pathlib import Path
from playwright.async_api import async_playwright, expect
from lovable_playwright_defaults import signed_in_context

SHOTS = Path(__file__).parent / "screenshots"; SHOTS.mkdir(parents=True, exist_ok=True)
expect.set_options(timeout=15_000)
URL = os.environ["SUPABASE_URL"]; KEY = os.environ["SUPABASE_PUBLISHABLE_KEY"]
assert URL.startswith("http://127.0.0.1"), "local draft backend only"
UID = "30a1995c-2cb0-4b75-8825-0fef33049e29"
TOKEN = None
def call(method, path, body=None):
    h = {"apikey": KEY, "Content-Type": "application/json", "Prefer": "return=representation", "Authorization": f"Bearer {TOKEN}"}
    r = urllib.request.Request(URL + "/rest/v1/" + path, method=method, headers=h, data=json.dumps(body).encode() if body is not None else None)
    try:
        with urllib.request.urlopen(r) as f:
            t = f.read().decode(); return json.loads(t) if t else None
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"{method} {path.split('?')[0]} -> {e.code} {e.read().decode()[:300]}")
NOW = dt.datetime(2026, 12, 29, 12, 0)
at = lambda days: (NOW + dt.timedelta(days=days)).strftime("%Y-%m-%dT10:00:00+00:00")

async def main():
    global TOKEN
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(headless=True)
        context = await signed_in_context(browser, viewport={"width": 1280, "height": 1800})
        page = await context.new_page()
        page.on("pageerror", lambda e: print("PAGEERROR:", e))
        try:
            await page.goto("http://localhost:8080/clients", wait_until="domcontentloaded")
            await page.evaluate("() => localStorage.setItem(\"cookie-consent\", \"x\")")
            TOKEN = await page.evaluate("() => { const k = Object.keys(localStorage).find(k => k.endsWith('-auth-token')); return k ? JSON.parse(localStorage.getItem(k)).access_token : null }")
            assert TOKEN, "not signed in"
            call("PATCH", f"profiles?user_id=eq.{UID}", {"onboarding_completed": True, "onboarding_state": {"setupSkipped": True}, "language": "uk", "currency": "EUR"})
            # ---- invented records, saved as the signed-in practice (same tables, rules and triggers as the app) ----
            for old in call("GET", "clients?name=eq.P0%20Child&select=id"):
                call("DELETE", f"income?client_id=eq.{old['id']}"); call("DELETE", f"appointments?client_id=eq.{old['id']}")
                call("DELETE", f"client_guardians?client_id=eq.{old['id']}"); call("DELETE", f"clients?id=eq.{old['id']}")
            kid = call("POST", "clients", {"user_id": UID, "name": "P0 Child", "is_child": True})[0]["id"]
            gm = call("POST", "guardian_contacts", {"user_id": UID, "full_name": "P0 Mother"})[0]["id"]
            gf = call("POST", "guardian_contacts", {"user_id": UID, "full_name": "P0 Father"})[0]["id"]
            lm = call("POST", "client_guardians", {"user_id": UID, "client_id": kid, "guardian_id": gm, "relationship": "mother"})[0]["id"]
            lf = call("POST", "client_guardians", {"user_id": UID, "client_id": kid, "guardian_id": gf, "relationship": "father"})[0]["id"]
            M = {}
            def meeting(tag, days, child, guardians, status="scheduled"):
                svc = call("POST", "services", {"user_id": UID, "name": f"P0-{tag}", "duration_minutes": 50, "price": 50})[0]["id"]
                a = call("POST", "appointments", {"user_id": UID, "client_id": kid, "service_id": svc, "scheduled_at": at(days), "duration_minutes": 50, "price": 50,
                                                  "includes_child": child, "guardian_link_ids": guardians})[0]
                if status == "completed":   # what the app does when a meeting is completed without a payment decision
                    call("PATCH", f"appointments?id=eq.{a['id']}", {"status": "completed", "payment_status": "waiting_for_payment"})
                    call("POST", "rpc/recalc_my_appointment_payment_status", {"p_appointment_id": a["id"]})
                M[tag] = a["id"]
            meeting("AheadFull", 7, False, [lm]); meeting("AheadPart", 8, False, [lm, lf]); meeting("AheadNone", 9, False, [lm])
            meeting("HeldPaid", -7, False, [lm], "completed"); meeting("HeldUnpaid", -6, False, [lm, lf], "completed")
            meeting("ChildPaid", -5, True, [], "completed"); meeting("JointPaid", -4, True, [lm], "completed"); meeting("HeldShared", -3, False, [lf], "completed")
            saved = {r["id"]: r for r in call("GET", f"appointments?client_id=eq.{kid}&select=id,client_id,includes_child,guardian_link_ids")}
            assert all(r["client_id"] == kid for r in saved.values())
            assert saved[M["AheadPart"]]["guardian_link_ids"] == [lm, lf] and saved[M["AheadPart"]]["includes_child"] is False
            assert saved[M["JointPaid"]]["includes_child"] is True and saved[M["JointPaid"]]["guardian_link_ids"] == [lm]
            print("saved: every meeting is on the child's card with its people")

            kpi = page.get_by_test_id("parents-kpi")
            async def tiles(label):
                txt = re.sub(r"\s*\n\s*", " | ", (await kpi.inner_text()).strip())
                print(f"[{label}] {txt}"); return txt
            async def open_tab():
                await page.goto(f"http://localhost:8080/clients/{kid}?tab=parents", wait_until="domcontentloaded")
                await expect(kpi).to_be_visible()
                await expect(kpi).not_to_contain_text("…")
            async def pay(tag, amount, joint=False):
                if joint: await page.get_by_role("radio", name=re.compile("^(Спільні|Joint)")).click()
                await page.get_by_role("button").filter(has_text=f"P0-{tag}").filter(visible=True).click()
                await page.get_by_test_id("register-payment").click()
                await page.locator("#add-payment-amount").fill(str(amount))
                await page.get_by_test_id("add-payment-submit").click()
                await expect(page.get_by_test_id("add-payment-dialog")).to_be_hidden()
                await expect(page.get_by_test_id("register-payment")).to_be_hidden()

            async def want(label, *parts):
                for p in parts: await expect(kpi).to_contain_text(p)
                await tiles(label)
            H, PD, OP, AM, DUE, J = "Проведено зустрічей з батьками", "Повністю оплачено", "Частково / не оплачено", "Оплачено€", "До сплати€", "Спільних зустрічей проведено"
            await open_tab(); await want("0 nothing paid", H + "3", PD + "0", OP + "0 / 3", AM + "0.00", DUE + "150.00", J + "1")
            await pay("HeldPaid", 50)
            await want("1 held parent meeting paid in the payment window (no reload)", H + "3", PD + "1", OP + "0 / 2", AM + "50.00", DUE + "100.00")
            await page.get_by_role("tablist").get_by_role("tab").nth(1).click()   # the card's meetings tab
            await pay("ChildPaid", 50)
            await page.reload(wait_until="domcontentloaded"); await expect(kpi).not_to_contain_text("…")
            await want("2 child meeting paid: parent figures unchanged", H + "3", PD + "1", AM + "50.00", DUE + "100.00")
            inc = call("POST", "income", {"user_id": UID, "client_id": kid, "amount": 100, "date": "2026-12-29", "status": "confirmed", "source": "manual"})[0]["id"]
            for tag in ("JointPaid", "HeldShared"):
                call("POST", "income_session_allocations", {"user_id": UID, "income_id": inc, "appointment_id": M[tag], "allocated_amount": 50})
                call("POST", "rpc/recalc_my_appointment_payment_status", {"p_appointment_id": M[tag]})
            await open_tab()
            await want("3 one receipt of 100 split over a joint and a parent meeting; one held parent meeting unpaid", H + "3", PD + "2", OP + "0 / 1", AM + "100.00", DUE + "50.00", J + "1", "оплачено: 1 · €50.00")
            await kpi.screenshot(path=str(SHOTS / "3_held.png"))
            await pay("HeldUnpaid", 20)
            await want("4 held parent meeting part-paid 20", PD + "2", OP + "1 / 0", AM + "120.00", DUE + "30.00")
            await pay("HeldUnpaid", 30)
            await want("5 remainder paid", PD + "3", OP + "0 / 0", AM + "150.00", DUE + "0.00")
            await pay("AheadPart", 20)
            await want("6 FUTURE parent meeting part-prepaid 20", H + "3", PD + "3", OP + "1 / 0", "з них наперед: 1", AM + "170.00", "з них наперед: €20.00", DUE + "0.00", "Залишок за ще не проведені: €30.00 — не борг")
            await pay("AheadFull", 50)
            await want("7 FUTURE parent meeting prepaid in full", H + "3", PD + "4", AM + "220.00", "з них наперед: €70.00", DUE + "0.00")
            await kpi.screenshot(path=str(SHOTS / "7_prepaid.png"))
            call("POST", "income", {"user_id": UID, "client_id": kid, "amount": 30, "date": "2026-12-29", "status": "confirmed", "source": "manual"})
            await open_tab()
            await want("8 unassigned family prepayment 30: parent figures unchanged", H + "3", PD + "4", AM + "220.00", DUE + "0.00")
            print("[db] allocations:", sorted((next(k for k, v in M.items() if v == r["appointment_id"]), float(r["allocated_amount"])) for r in call("GET", "income_session_allocations?select=appointment_id,allocated_amount")))
            print("[db] statuses:", sorted((next(k for k, v in M.items() if v == r["id"]), r["status"], r["payment_status"]) for r in call("GET", f"appointments?client_id=eq.{kid}&select=id,status,payment_status")))
            print("[db] received in total:", sum(float(r["amount"]) for r in call("GET", f"income?client_id=eq.{kid}&select=amount")))
            await page.screenshot(path=str(SHOTS / "8_page.png"))
            adv = call("GET", f"income_session_allocations?appointment_id=eq.{M['AheadFull']}&select=income_id")[0]["income_id"]
            call("DELETE", f"income_session_allocations?income_id=eq.{adv}"); call("DELETE", f"income?id=eq.{adv}")
            call("POST", "rpc/recalc_my_appointment_payment_status", {"p_appointment_id": M["AheadFull"]})
            await open_tab()
            await want("9 full advance payment deleted, page refreshed", H + "3", PD + "3", AM + "170.00", "з них наперед: €20.00", DUE + "0.00")
            await page.get_by_role("tablist").get_by_role("tab").nth(3).click()   # Finance
            print("[card Finance]", re.sub(r"\s*\n\s*", " | ", (await page.get_by_role("tabpanel").inner_text()).strip())[:500])
        except Exception:
            print("FAILED at", page.url)
            print((await page.locator("body").aria_snapshot())[:6000])
            await page.screenshot(path=str(SHOTS / "failure.png"))
            raise
        await browser.close()
asyncio.run(main())
