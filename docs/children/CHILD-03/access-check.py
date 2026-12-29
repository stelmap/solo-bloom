"""CHILD-03 access check. Runs ONLY against this draft's local backend (127.0.0.1:8001)
with the two invented example accounts; it creates and removes its own rows and sends nothing."""
import json, os, sys, urllib.request, urllib.error, datetime
URL = os.environ["SUPABASE_URL"]; KEY = os.environ["SUPABASE_PUBLISHABLE_KEY"]; PW = os.environ["DEMO_PW"]; SVC = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
assert URL.startswith("http://127.0.0.1"), "local draft backend only"
A_ID, B_ID = "00000000-0000-4000-8000-000000000001", "00000000-0000-4000-8000-000000000002"
A_CLIENT, B_CLIENT = "10000000-0000-4000-8000-000000000001", "10000000-0000-4000-8000-000000000002"
A_SVC, B_SVC = "11000000-0000-4000-8000-000000000001", "11000000-0000-4000-8000-000000000002"

def call(method, path, token=None, body=None, key=KEY):
    h = {"apikey": key, "Content-Type": "application/json", "Prefer": "return=representation"}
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
count = lambda table, q, tok=A: len(call("GET", R + f"{table}?{q}&select=id", tok)[1] or [])
before = {t: count(t, "id=not.is.null") for t in ("appointments", "income", "expected_payments", "recurring_rules", "clients")}

# --- fixtures (invented): two children of practice A sharing one contact, one child of practice B
call("PATCH", R + f"clients?id=eq.{A_CLIENT}", A, {"is_child": True}); call("PATCH", R + f"clients?id=eq.{B_CLIENT}", B, {"is_child": True})
s, d = call("POST", R + "clients", A, {"user_id": A_ID, "name": "CHILD-03 Sibling Test", "is_child": True}); assert s == 201, d; SIB = d[0]["id"]
g = lambda tok, uid, name: call("POST", R + "guardian_contacts", tok, {"user_id": uid, "full_name": name})[1][0]["id"]
GM, GF, GB = g(A, A_ID, "CHILD-03 Mother"), g(A, A_ID, "CHILD-03 Father"), g(B, B_ID, "CHILD-03 Other practice")
l = lambda tok, uid, cid, gid, rel: call("POST", R + "client_guardians", tok, {"user_id": uid, "client_id": cid, "guardian_id": gid, "relationship": rel})[1][0]["id"]
L1, L2, L3, LB = l(A, A_ID, A_CLIENT, GM, "mother"), l(A, A_ID, A_CLIENT, GF, "father"), l(A, A_ID, SIB, GM, "mother"), l(B, B_ID, B_CLIENT, GB, "guardian")
apt = lambda **k: {"user_id": A_ID, "client_id": A_CLIENT, "service_id": A_SVC, "scheduled_at": "2031-03-03T10:00:00Z", "duration_minutes": 50, "price": 200, **k}
made = []
def add(tok=A, **k):
    s, d = call("POST", R + "appointments", tok, apt(**k))
    if s == 201: made.append(d[0]["id"])
    return s, d

s, d = add(); check("a meeting saved the old way is for the client alone", s == 201 and d[0]["includes_child"] is True and d[0]["guardian_link_ids"] == [], d)
s, d = add(includes_child=False, guardian_link_ids=[L1]); check("one guardian alone: one meeting on the child's card", s == 201 and d[0]["client_id"] == A_CLIENT and d[0]["guardian_link_ids"] == [L1] and d[0]["price"] == 200, d); P1 = d[0]["id"] if s == 201 else None
s, d = add(includes_child=True, guardian_link_ids=[L1, L2]); check("child + both parents: still one meeting, one price", s == 201 and len(d) == 1 and d[0]["price"] == 200, d); J1 = d[0]["id"] if s == 201 else None
check("no extra clients, charges or payment rows were created", count("clients", "id=not.is.null") == before["clients"] + 1 and count("income", "id=not.is.null") == before["income"] and count("expected_payments", f"appointment_id=in.({','.join(made)})") == 0, (made,))
check("group tables untouched", count("group_sessions", f"appointment_id=in.({','.join(made)})") == 0)

s, d = add(includes_child=False, guardian_link_ids=[]); check("a meeting for nobody is refused", s >= 400 and "FAMILY_PARTICIPANTS_EMPTY" in msg(d), (s, d))
s, d = add(guardian_link_ids=[L3]); check("a sibling's link is refused on this child's meeting", s >= 400 and "WRONG_CASE" in msg(d), (s, d))
s, d = add(guardian_link_ids=[LB]); check("another practice's guardian is refused", s >= 400 and "WRONG_CASE" in msg(d), (s, d))
s, d = add(guardian_link_ids=[L1, L1]); check("the same guardian twice is refused", s >= 400 and "INVALID" in msg(d), (s, d))
s, d = call("POST", R + "appointments", B, apt(guardian_link_ids=[L1])); check("another practice cannot write a meeting here", s in (401, 403), (s, d))
s, d = call("POST", R + "appointments", B, {**apt(guardian_link_ids=[L1]), "user_id": B_ID, "client_id": B_CLIENT, "service_id": B_SVC}); check("another practice cannot use this practice's guardian", s >= 400 and "WRONG_CASE" in msg(d), (s, d))
s, d = call("GET", R + f"appointments?id=eq.{J1}&select=id", B); check("another practice cannot read the meeting", d == [], d)
s, d = call("GET", R + f"appointments?id=eq.{J1}&select=id"); check("anonymous cannot read the meeting", s in (401, 403) or d == [], (s, d))
s, d = call("PATCH", R + f"appointments?id=eq.{P1}", B, {"guardian_link_ids": [LB]}); check("another practice cannot change the participants", d == [], d)

s, d = call("PATCH", R + f"appointments?id=eq.{P1}", A, {"client_id": SIB}); check("moving the meeting to a sibling with the old people is refused", s >= 400 and "WRONG_CASE" in msg(d), (s, d))
s, d = call("PATCH", R + f"appointments?id=eq.{P1}", A, {"client_id": SIB, "includes_child": False, "guardian_link_ids": [L3]}); check("moving with the sibling's own link works", s == 200 and d[0]["guardian_link_ids"] == [L3], d)
call("PATCH", R + f"appointments?id=eq.{P1}", A, {"client_id": A_CLIENT, "includes_child": False, "guardian_link_ids": [L1]})

# archive the father: history stays, new choices are refused
call("PATCH", R + f"client_guardians?id=eq.{L2}", A, {"archived_at": "2026-12-28T12:00:00Z"})
s, d = call("GET", R + f"appointments?id=eq.{J1}&select=guardian_link_ids", A); check("an archived guardian stays on the earlier meeting", d[0]["guardian_link_ids"] == [L1, L2], d)
s, d = call("PATCH", R + f"appointments?id=eq.{J1}", A, {"notes": "edited", "scheduled_at": "2031-03-04T11:00:00Z"}); check("that meeting can still be edited and moved", s == 200 and d[0]["guardian_link_ids"] == [L1, L2], d)
s, d = call("PATCH", R + f"appointments?id=eq.{J1}", A, {"includes_child": False, "guardian_link_ids": [L1, L2]}); check("changing other people keeps the archived one", s == 200, d)
s, d = add(guardian_link_ids=[L2]); check("an archived guardian cannot be chosen for a new meeting", s >= 400 and "ARCHIVED" in msg(d), (s, d))
s, d = call("PATCH", R + f"appointments?id=eq.{P1}", A, {"guardian_link_ids": [L1, L2]}); check("…nor newly added to another meeting", s >= 400 and "ARCHIVED" in msg(d), (s, d))
call("PATCH", R + f"client_guardians?id=eq.{L2}", A, {"archived_at": None})

# repeating series
rule = lambda **k: {"user_id": A_ID, "client_id": A_CLIENT, "service_id": A_SVC, "time": "10:00", "duration_minutes": 50, "price": 200, "days_of_week": [1], "interval_weeks": 1, **k}
today = datetime.date.today(); last_mon = today - datetime.timedelta(days=today.weekday() or 7)
s, d = call("POST", R + "recurring_rules", A, rule(start_date=str(last_mon), guardian_link_ids=[LB])); check("a series with another practice's guardian is refused", s >= 400 and "WRONG_CASE" in msg(d), (s, d))
s, d = call("POST", R + "recurring_rules", A, rule(start_date=str(last_mon), includes_child=True, guardian_link_ids=[L1], generated_until=str(last_mon))); check("a series keeps its people", s == 201 and d[0]["guardian_link_ids"] == [L1], d); RULE = d[0]["id"]
s, d = add(scheduled_at=f"{last_mon}T10:00:00Z", recurring_rule_id=RULE, guardian_link_ids=[L1]); assert s == 201, d
rpc = lambda dry: call("POST", R + "rpc/extend_recurring_series", SVC, {"p_dry_run": dry, "p_user_id": A_ID}, key=SVC)
s, d = call("POST", R + "rpc/extend_recurring_series", A, {"p_dry_run": True}); check("the owner's browser cannot run the nightly continuation", s in (401, 403, 404), (s, d))
s, d = rpc(False); n = (d or {}).get("meetings_created", 0); check("nightly continuation adds the following meetings", s == 200 and n > 40, d)
s, d = call("GET", R + f"appointments?recurring_rule_id=eq.{RULE}&select=id,client_id,includes_child,guardian_link_ids,price&limit=200", A)
check("every continued meeting has the same people, child card and price", len(d) == n + 1 and all(a["guardian_link_ids"] == [L1] and a["includes_child"] and a["client_id"] == A_CLIENT and a["price"] == 200 for a in d), len(d))
s, d = rpc(False); check("a second run adds nothing (no duplicates)", s == 200 and d["meetings_created"] == 0, d)
call("PATCH", R + f"client_guardians?id=eq.{L1}", A, {"archived_at": "2026-12-28T12:00:00Z"})
call("PATCH", R + f"recurring_rules?id=eq.{RULE}", A, {"generated_until": str(last_mon)})
s, d = rpc(True); check("a series whose guardian was removed is paused for the owner's decision", s == 200 and (d.get("not_extended") or {}).get("participant_removed_needs_decision") == 1 and d["meetings_created"] == 0, d)

# clean up: leave the example data as it was
call("DELETE", R + f"appointments?recurring_rule_id=eq.{RULE}", A); call("DELETE", R + f"recurring_rules?id=eq.{RULE}", A)
for i in made: call("DELETE", R + f"appointments?id=eq.{i}", A)
for x in (L1, L2, L3): call("DELETE", R + f"client_guardians?id=eq.{x}", A)
call("DELETE", R + f"client_guardians?id=eq.{LB}", B)
for x in (GM, GF): call("DELETE", R + f"guardian_contacts?id=eq.{x}", A)
call("DELETE", R + f"guardian_contacts?id=eq.{GB}", B); call("DELETE", R + f"clients?id=eq.{SIB}", A)
call("PATCH", R + f"clients?id=eq.{A_CLIENT}", A, {"is_child": False}); call("PATCH", R + f"clients?id=eq.{B_CLIENT}", B, {"is_child": False})
after = {t: count(t, "id=not.is.null") for t in before}
check("clean-up left the example data as it was", after == before and count("guardian_contacts", "full_name=like.CHILD-03*") == 0, (before, after))
print(f"\n{ok} passed, {fail} failed"); sys.exit(1 if fail else 0)
