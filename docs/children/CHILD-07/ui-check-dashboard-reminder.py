import asyncio, json, os, re, urllib.request, urllib.error, datetime as dt
from pathlib import Path
from playwright.async_api import async_playwright, expect
from lovable_playwright_defaults import signed_in_context

SHOTS = Path(__file__).parent / "screenshots"; SHOTS.mkdir(parents=True, exist_ok=True)
expect.set_options(timeout=15_000)
URL = os.environ["SUPABASE_URL"]; KEY = os.environ["SUPABASE_PUBLISHABLE_KEY"]
assert URL.startswith("http://127.0.0.1"), "local draft backend only"
UID = "b1070196-db0a-4f79-a0ea-56cdb4cb6bc9"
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
            for t in ("income", "appointments", "client_guardians", "guardian_contacts", "clients", "services"): call("DELETE", f"{t}?user_id=eq.{UID}")
            kid = call("POST", "clients", {"user_id": UID, "name": "RM Child", "is_child": True})[0]["id"]
            call("POST", "clients", {"user_id": UID, "name": "RM Adult"})
            gm = call("POST", "guardian_contacts", {"user_id": UID, "full_name": "RM Mother"})[0]["id"]
            gf = call("POST", "guardian_contacts", {"user_id": UID, "full_name": "RM Father"})[0]["id"]
            lm = call("POST", "client_guardians", {"user_id": UID, "client_id": kid, "guardian_id": gm, "relationship": "mother"})[0]["id"]
            lf = call("POST", "client_guardians", {"user_id": UID, "client_id": kid, "guardian_id": gf, "relationship": "father"})[0]["id"]
            saved = call("PATCH", f"client_guardians?id=eq.{lm}", {"parent_meeting_every": 5, "parent_meeting_since": "2026-12-01"})[0]
            assert saved["parent_meeting_every"] == 5 and saved["parent_meeting_since"] == "2026-12-01"
            assert call("GET", f"client_guardians?id=eq.{lf}&select=parent_meeting_every")[0]["parent_meeting_every"] is None
            print("saved: mother every 5 from 1 Dec; father's own setting untouched (off)")
            def meeting(tag, days, child, guardians, status="scheduled"):
                svc = call("POST", "services", {"user_id": UID, "name": f"RM-{tag}", "duration_minutes": 50, "price": 50})[0]["id"]
                a = call("POST", "appointments", {"user_id": UID, "client_id": kid, "service_id": svc, "scheduled_at": at(days), "duration_minutes": 50, "price": 50,
                                                  "includes_child": child, "guardian_link_ids": guardians})[0]
                if status != "scheduled":
                    call("PATCH", f"appointments?id=eq.{a['id']}", {"status": status, **({"payment_status": "waiting_for_payment"} if status == "completed" else {})})
                return a["id"]
            meeting("Old", -40, True, [], "completed")                       # before the count-from date: must not count
            for i in range(1, 5): meeting(f"C{i}", -10 + i, True, [], "completed")
            meeting("C5", -5, True, [])                                     # the fifth, still to be completed in the app
            meeting("Cancelled", -4, True, [], "cancelled"); meeting("NoShow", -4, True, [], "no-show")
            paid_only = meeting("PaidOnly", 3, True, [])                    # future child meeting, paid but not held
            inc = call("POST", "income", {"user_id": UID, "client_id": kid, "amount": 50, "date": "2026-12-29", "status": "confirmed", "source": "manual"})[0]["id"]
            call("POST", "income_session_allocations", {"user_id": UID, "income_id": inc, "appointment_id": paid_only, "allocated_amount": 50})

            toggle = page.get_by_test_id("att-parentMeetings-toggle"); block = page.get_by_test_id("att-parentMeetings")
            nav = page.get_by_role("navigation")
            async def dashboard(reload=True):
                if reload: await page.goto("http://localhost:8080/dashboard", wait_until="domcontentloaded")
                await expect(page.locator("#needs-attention")).to_be_visible()
                await expect(page.locator("#needs-attention .animate-pulse")).to_have_count(0)
            await dashboard()
            await expect(page.locator("#needs-attention")).to_contain_text("Клієнти без наступної зустрічі")   # other categories have loaded (clients without a next meeting)
            await expect(toggle).to_have_count(0)
            print("check 1 ok: 4 of 5 held (plus an older, a paid-only, a cancelled and a missed one) -> no parent-meeting item on the Dashboard")

            await page.goto(f"http://localhost:8080/clients/{kid}?tab=sessions", wait_until="domcontentloaded")
            await page.get_by_role("button").filter(has_text="RM-C5").filter(visible=True).click()
            await page.get_by_test_id("complete-meeting").click()
            await expect(page.get_by_test_id("complete-meeting")).to_be_hidden()
            await nav.get_by_role("link", name="Головна").click()          # in-app navigation, no page reload
            await dashboard(reload=False)
            await expect(toggle).to_be_visible(); await expect(toggle).to_contain_text("Батьківські зустрічі")
            await toggle.click()
            await expect(block).to_contain_text("RM Child"); await expect(block).to_contain_text("RM Mother 5/5"); await expect(block).to_contain_text("Запланувати")
            await expect(block).not_to_contain_text("RM Adult"); await expect(block.get_by_role("listitem")).to_have_count(1)
            await page.locator("#needs-attention").screenshot(path=str(SHOTS / "2_dashboard_due.png"))
            print("check 2 ok: fifth meeting completed with the app's own button -> Dashboard shows it without a reload:", re.sub(r"\s*\n\s*", " | ", await block.inner_text()))

            await block.get_by_role("button").filter(has_text="RM Child").click()
            await expect(page).to_have_url(re.compile(rf"/clients/{kid}\?tab=parents"))
            await expect(page.get_by_text("5 з 5 зустрічей з дитиною")).to_be_visible()
            print("check 3 ok: the row opens the child's Parents tab, which shows 5 з 5")
            call("PATCH", f"client_guardians?id=eq.{lf}", {"parent_meeting_every": 2})
            await dashboard(); await toggle.click()
            await expect(block).to_contain_text("RM Mother 5/5"); await expect(block).to_contain_text("RM Father 6/2"); await expect(block.get_by_role("listitem")).to_have_count(1)
            print("check 5 ok: father every 2 -> still one row for the child, naming both:", re.sub(r"\s*\n\s*", " | ", await block.inner_text()))

            meeting("ParentBooked", 6, False, [lm])
            await dashboard(); await toggle.click()
            await expect(block).to_contain_text("RM Mother 5/5 — Зустріч з батьками заплановано на")
            print("check 6 ok: a booked parent meeting does not clear it; the date is shown:", re.sub(r"\s*\n\s*", " | ", await block.inner_text()))

            meeting("ParentHeld", -1, False, [lm], "completed")
            await dashboard(); await toggle.click()
            await expect(block).to_contain_text("RM Father 6/2"); await expect(block).not_to_contain_text("RM Mother")
            print("check 7 ok: a held meeting with the mother clears only her:", re.sub(r"\s*\n\s*", " | ", await block.inner_text()))

            meeting("JointHeld", 0, True, [lf], "completed") if False else None
            j = meeting("Joint", -1, True, [lf], "completed")
            await dashboard(); await expect(toggle).to_be_visible()
            call("PATCH", f"client_guardians?id=eq.{lf}", {"parent_meeting_joint": True})
            await dashboard(); await expect(page.locator("#needs-attention")).to_contain_text("Клієнти без наступної зустрічі"); await expect(toggle).to_have_count(0)
            print("check 8 ok: a held joint meeting clears the father only after 'joint also counts' is ticked")
            call("PATCH", f"client_guardians?id=eq.{lf}", {"parent_meeting_joint": False})
            await dashboard(); await expect(toggle).to_be_visible()
            call("PATCH", f"clients?id=eq.{kid}", {"status": "archived"})
            await dashboard(); await expect(page.locator("#needs-attention .animate-pulse")).to_have_count(0); await expect(toggle).to_have_count(0)
            print("check 9 ok: archiving the child removes the item")
        except Exception:
            print("FAILED at", page.url)
            print((await page.locator("body").aria_snapshot())[:6000])
            await page.screenshot(path=str(SHOTS / "failure.png"))
            raise
        await browser.close()
asyncio.run(main())
