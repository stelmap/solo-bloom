"""CHILD-07 access check. Runs ONLY against this draft's local backend (127.0.0.1:8001)
with the two invented example accounts; it creates and removes its own rows and sends nothing."""
import json, os, urllib.request, urllib.error
URL = os.environ["SUPABASE_URL"]; KEY = os.environ["SUPABASE_PUBLISHABLE_KEY"]; PW = os.environ["DEMO_PW"]
assert URL.startswith("http://127.0.0.1"), "local draft backend only"
A_ID, B_ID = "00000000-0000-4000-8000-000000000001", "00000000-0000-4000-8000-000000000002"
A_ADULT, B_CLIENT = "10000000-0000-4000-8000-000000000001", "10000000-0000-4000-8000-000000000002"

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
    ok, fail = (ok + 1, fail) if cond else (ok, fail + 1)
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else f"  -> {detail}"))
msg = lambda d: (d or {}).get("message", "") if isinstance(d, dict) else ""
A, B = login("demo@example.com"), login("viktor@example.com")
R = "/rest/v1/"; PWK = R + "child_parent_work"
count = lambda table, tok=A: len(call("GET", R + f"{table}?select=id", tok)[1] or [])
before = {t: count(t) for t in ("appointments", "income", "expected_payments", "clients", "child_parent_work")}
adult_before = call("GET", R + f"clients?id=eq.{A_ADULT}&select=*", A)[1][0]

# fixtures (invented): two children of practice A with one guardian each, one child of practice B
mk = lambda tok, uid, name: call("POST", R + "clients", tok, {"user_id": uid, "name": name, "is_child": True})[1][0]["id"]
KID, SIB, BKID = mk(A, A_ID, "CHILD-07 Child"), mk(A, A_ID, "CHILD-07 Sibling"), mk(B, B_ID, "CHILD-07 Other practice child")
g = lambda tok, uid, name: call("POST", R + "guardian_contacts", tok, {"user_id": uid, "full_name": name})[1][0]["id"]
GM, GS, GB = g(A, A_ID, "CHILD-07 Mother"), g(A, A_ID, "CHILD-07 Sibling parent"), g(B, B_ID, "CHILD-07 Other practice parent")
l = lambda tok, uid, cid, gid: call("POST", R + "client_guardians", tok, {"user_id": uid, "client_id": cid, "guardian_id": gid, "relationship": "mother"})[1][0]["id"]
L1, LS, LB = l(A, A_ID, KID, GM), l(A, A_ID, SIB, GS), l(B, B_ID, BKID, GB)
row = lambda **k: {"user_id": A_ID, "client_id": KID, **k}
up = lambda body, tok=A: call("POST", PWK + "?on_conflict=client_id", tok, body, prefer="return=representation,resolution=merge-duplicates")

s, d = call("GET", PWK + "?select=client_id", None); check("anonymous visitors cannot read", s in (401, 403) or d == [], (s, d))
s, d = call("POST", PWK, None, row()); check("anonymous visitors cannot write", s in (401, 403), (s, d))
s, d = up(row(notes="private goals")); check("owner saves notes for own child", s in (200, 201) and d[0]["notes"] == "private goals", (s, d))
s, d = up(row(notes="updated")); check("still one record per child after a second save", s in (200, 201) and len(call("GET", PWK + f"?client_id=eq.{KID}&select=id", A)[1]) == 1, (s, d))

# the reminder lives on each child–guardian link
CG = R + "client_guardians"
s, d = call("GET", CG + f"?id=eq.{L1}&select=parent_meeting_every,parent_meeting_joint", A); check("no reminder by default", d[0]["parent_meeting_every"] is None and d[0]["parent_meeting_joint"] is False, d)
s, d = call("PATCH", CG + f"?id=eq.{L1}", A, {"parent_meeting_every": 2, "parent_meeting_since": "2026-01-01"}); check("owner sets every 2nd meeting for one guardian", s == 200 and d[0]["parent_meeting_every"] == 2 and d[0]["receives_reminders"] is False, (s, d))
s, d = call("GET", CG + f"?id=eq.{LS}&select=parent_meeting_every", A); check("the sibling's link is not changed", d[0]["parent_meeting_every"] is None, d)
s, d = call("PATCH", CG + f"?id=eq.{L1}", A, {"parent_meeting_every": 0}); check("0 refused", s >= 400, (s, d))
s, d = call("PATCH", CG + f"?id=eq.{L1}", A, {"parent_meeting_every": 105}); check("more than 104 refused", s >= 400, (s, d))
s, d = call("PATCH", CG + f"?id=eq.{L1}", B, {"parent_meeting_every": 9}); check("another practice cannot change the reminder", d == [] and call("GET", CG + f"?id=eq.{L1}&select=parent_meeting_every", A)[1][0]["parent_meeting_every"] == 2, (s, d))
s, d = call("PATCH", CG + f"?id=eq.{L1}", A, {"parent_meeting_every": None}); check("owner switches the reminder off", s == 200 and d[0]["parent_meeting_every"] is None, (s, d))

s, d = call("GET", PWK + f"?client_id=eq.{KID}&select=notes", B); check("another practice cannot read notes or settings", s == 200 and d == [], (s, d))
s, d = call("PATCH", PWK + f"?client_id=eq.{KID}", B, {"notes": "x"}); check("another practice cannot edit", d == [], (s, d))
s, d = call("DELETE", PWK + f"?client_id=eq.{KID}", B); check("another practice cannot delete", d == [] and len(call("GET", PWK + f"?client_id=eq.{KID}&select=id", A)[1]) == 1, (s, d))
s, d = call("POST", PWK, B, {"user_id": B_ID, "client_id": KID}); check("another practice cannot attach a record to this child", s >= 400, (s, d))
s, d = call("POST", PWK, B, {"user_id": A_ID, "client_id": BKID}); check("a record cannot be written in another owner's name", s >= 400, (s, d))
s, d = call("POST", PWK, A, {"user_id": A_ID, "client_id": BKID}); check("own record on another practice's child refused", s >= 400 and "OWNER_MISMATCH" in msg(d), (s, d))
s, d = call("POST", PWK, A, {"user_id": A_ID, "client_id": A_ADULT}); check("adult client cannot get parent work", s >= 400 and "NOT_CHILD" in msg(d), (s, d))
s, d = call("PATCH", PWK + f"?client_id=eq.{KID}", A, {"client_id": SIB}); check("a record cannot be moved to another child", s >= 400 and "IMMUTABLE" in msg(d), (s, d))
s, d = call("GET", R + f"clients?id=eq.{KID}&select=*", A); check("private notes are not part of the client record", d[0].get("notes") != "updated", d)

# clean-up: removing the test children removes their parent work with them
for tok, ids in ((A, (L1, LS)), (B, (LB,))):
    for i in ids: call("DELETE", R + f"client_guardians?id=eq.{i}", tok)
for tok, ids in ((A, (GM, GS)), (B, (GB,))):
    for i in ids: call("DELETE", R + f"guardian_contacts?id=eq.{i}", tok)
for tok, ids in ((A, (KID, SIB)), (B, (BKID,))):
    for i in ids: call("DELETE", R + f"clients?id=eq.{i}", tok)
after = {t: count(t) for t in before}
check("no meeting, payment or client rows were created; parent work removed with the test child", after == before, (before, after))
check("existing adult client untouched", call("GET", R + f"clients?id=eq.{A_ADULT}&select=*", A)[1][0] == adult_before)
print(f"\n{ok} passed, {fail} failed")
