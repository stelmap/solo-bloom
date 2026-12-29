"""CHILD-01/02 access check. Runs ONLY against this draft's local backend (127.0.0.1:8001)
with the two invented example accounts; it creates and removes its own rows."""
import json, os, sys, urllib.request, urllib.error
URL = os.environ["SUPABASE_URL"]; KEY = os.environ["SUPABASE_PUBLISHABLE_KEY"]; PW = os.environ["DEMO_PW"]
assert URL.startswith("http://127.0.0.1"), "local draft backend only"
A_ID, B_ID = "00000000-0000-4000-8000-000000000001", "00000000-0000-4000-8000-000000000002"
A_CLIENT, B_CLIENT = "10000000-0000-4000-8000-000000000001", "10000000-0000-4000-8000-000000000002"

def call(method, path, token=None, body=None, prefer="return=representation"):
    h = {"apikey": KEY, "Content-Type": "application/json", "Prefer": prefer}
    if token: h["Authorization"] = f"Bearer {token}"
    r = urllib.request.Request(URL + path, method=method, headers=h, data=json.dumps(body).encode() if body is not None else None)
    try:
        with urllib.request.urlopen(r) as f:
            t = f.read().decode(); return f.status, (json.loads(t) if t else None)
    except urllib.error.HTTPError as e:
        t = e.read().decode(); return e.code, (json.loads(t) if t else None)

def login(email):
    s, d = call("POST", "/auth/v1/token?grant_type=password", body={"email": email, "password": PW}); assert s == 200, d
    return d["access_token"]

ok = fail = 0
def check(name, cond, detail=""):
    global ok, fail
    if cond: ok += 1
    else: fail += 1
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else f"  -> {detail}"))
msg = lambda d: (d or {}).get("message", "") if isinstance(d, dict) else ""

A, B = login("demo@example.com"), login("viktor@example.com")
R = "/rest/v1/"
s, d = call("GET", R + "clients?select=id,is_child,date_of_birth", A)
check("existing clients are adult, no birth date", s == 200 and all(not c["is_child"] and c["date_of_birth"] is None for c in d), d)

s, d = call("GET", R + "guardian_contacts?select=id"); check("anonymous cannot read contacts", s in (401, 403) or d == [], (s, d))
s, d = call("POST", R + "guardian_contacts", None, {"user_id": A_ID, "full_name": "Anon"}); check("anonymous cannot add contacts", s in (401, 403), (s, d))

s, d = call("POST", R + "guardian_contacts", A, {"user_id": A_ID, "full_name": "Olena Test", "email": "parent@example.com"}); check("owner adds a contact", s == 201, d); GA = d[0]["id"]
s, d = call("POST", R + "guardian_contacts", A, {"user_id": A_ID, "full_name": "Olena Other", "email": "parent@example.com"}); check("same email stays two separate contacts (no merge)", s == 201, d); GA2 = d[0]["id"]
s, d = call("POST", R + "guardian_contacts", B, {"user_id": B_ID, "full_name": "Viktor Parent"}); check("second practice adds its own contact", s == 201, d); GB = d[0]["id"]
s, d = call("POST", R + "guardian_contacts", B, {"user_id": A_ID, "full_name": "Planted"}); check("cannot add a contact into another practice", s in (401, 403), (s, d))
s, d = call("GET", R + f"guardian_contacts?id=eq.{GA}&select=id", B); check("another practice cannot read the contact", d == [], d)
s, d = call("PATCH", R + f"guardian_contacts?id=eq.{GA}", B, {"full_name": "Hacked"}); check("another practice cannot edit the contact", d == [], d)

link = lambda uid, cid, gid, **k: {"user_id": uid, "client_id": cid, "guardian_id": gid, **k}
s, d = call("POST", R + "client_guardians", A, link(A_ID, A_CLIENT, GA)); check("adult client cannot get guardians", s >= 400 and "NOT_CHILD" in msg(d), (s, d))
s, d = call("PATCH", R + f"clients?id=eq.{A_CLIENT}", A, {"is_child": True, "date_of_birth": "2016-05-04"}); check("owner marks own client as child", s == 200 and d[0]["is_child"], d)
s, d = call("PATCH", R + f"clients?id=eq.{B_CLIENT}", B, {"is_child": True}); check("second practice marks its client as child", s == 200, d)
s, d = call("PATCH", R + f"clients?id=eq.{A_CLIENT}", A, {"date_of_birth": "1800-01-01"}); check("impossible birth date refused", s >= 400, (s, d))

s, d = call("POST", R + "client_guardians", A, link(A_ID, B_CLIENT, GA)); check("cannot link own contact to another practice's child", s >= 400 and "OWNER_MISMATCH" in msg(d), (s, d))
s, d = call("POST", R + "client_guardians", A, link(A_ID, A_CLIENT, GB)); check("cannot link another practice's contact to own child", s >= 400, (s, d))
s, d = call("POST", R + "client_guardians", B, link(A_ID, A_CLIENT, GA)); check("cannot write a link on behalf of another practice", s in (401, 403), (s, d))
s, d = call("POST", R + "client_guardians", A, link(A_ID, A_CLIENT, GA, relationship="aunt")); check("unknown relationship refused", s >= 400, (s, d))

s, d = call("POST", R + "client_guardians", A, link(A_ID, A_CLIENT, GA, relationship="mother")); check("owner links contact to child", s == 201, d); L1 = d[0]
check("no permission is set from the relationship", not any(L1[k] for k in ("is_primary", "is_payer", "receives_reminders", "is_verified_representative")) and L1["verified_at"] is None, L1)
s, d = call("POST", R + "client_guardians", A, link(A_ID, A_CLIENT, GA, relationship="guardian")); check("same contact cannot be linked twice while active", s == 409, (s, d))
s, d = call("PATCH", R + f"client_guardians?id=eq.{L1['id']}", A, {"is_primary": True, "is_verified_representative": True}); check("permissions are set independently; verification gets a date", s == 200 and d[0]["is_primary"] and d[0]["verified_at"] and not d[0]["is_payer"] and not d[0]["receives_reminders"], d)
s, d = call("POST", R + "client_guardians", A, link(A_ID, A_CLIENT, GA2, relationship="father", is_primary=True)); check("second primary contact refused", s == 409, (s, d))
s, d = call("POST", R + "client_guardians", A, link(A_ID, A_CLIENT, GA2, relationship="father", is_payer=True)); check("second contact with payer only", s == 201 and d[0]["is_payer"] and not d[0]["is_primary"], d); L2 = d[0]
s, d = call("PATCH", R + f"client_guardians?id=eq.{L1['id']}", A, {"client_id": B_CLIENT}); check("a link cannot be moved to another child", s >= 400 and "IMMUTABLE" in msg(d), (s, d))
s, d = call("GET", R + "client_guardians?select=id", B); check("another practice sees none of these links", d == [], d)
s, d = call("PATCH", R + f"client_guardians?id=eq.{L1['id']}", B, {"is_payer": True}); check("another practice cannot change permissions", d == [], d)
s, d = call("GET", R + f"client_guardians?client_id=eq.{A_CLIENT}&select=id,relationship,guardian:guardian_contacts(full_name)", A); check("link reads with its contact", s == 200 and len(d) == 2 and d[0]["guardian"]["full_name"], d)

s, d = call("PATCH", R + f"client_guardians?id=eq.{L1['id']}", A, {"archived_at": "2026-12-28T12:00:00Z", "archive_reason": "test", "is_primary": False}); check("archiving keeps the row", s == 200 and d[0]["archived_at"], d)
s, d = call("POST", R + "client_guardians", A, link(A_ID, A_CLIENT, GA, relationship="mother", is_primary=True)); check("after archiving, the contact can be linked again and be primary", s == 201, d); L3 = d[0]
s, d = call("GET", R + f"client_guardians?client_id=eq.{A_CLIENT}&select=id,archived_at", A); check("history keeps archived and active links (3 rows)", len(d) == 3, d)
s, d = call("DELETE", R + f"guardian_contacts?id=eq.{GA}", A); check("a contact in use cannot be deleted", s == 409, (s, d))
s, d = call("GET", R + f"clients?id=eq.{A_CLIENT}&select=email,phone,notification_preference", A); check("client's own contact fields untouched by guardians", d[0]["email"] == "iryna.kovalchuk@example.com" and d[0]["notification_preference"] == "no_reminder", d)

# clean up: leave the example data as it was
call("DELETE", R + f"client_guardians?client_id=eq.{A_CLIENT}", A)
for g in (GA, GA2): call("DELETE", R + f"guardian_contacts?id=eq.{g}", A)
call("DELETE", R + f"guardian_contacts?id=eq.{GB}", B)
call("PATCH", R + f"clients?id=eq.{A_CLIENT}", A, {"is_child": False, "date_of_birth": None})
call("PATCH", R + f"clients?id=eq.{B_CLIENT}", B, {"is_child": False})
s, d = call("GET", R + "guardian_contacts?select=id", A); s2, d2 = call("GET", R + "client_guardians?select=id", A)
check("clean-up left no test rows", d == [] and d2 == [], (d, d2))
print(f"\n{ok} passed, {fail} failed"); sys.exit(1 if fail else 0)
