"""The "lock" pad function on the PC (real app.py code, stand-ins around it): while locked, keys and turns do nothing,
anything that asks for the layer view (a save's reload, the end of a sync, a message closing) gets the lock screen
back, and only holding the encoder 3 s unlocks.   py tools/dev/tests/sim_lock.py
"""
import os
import sys
import types

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.normpath(os.path.join(HERE, "..", "..", "..", "EMBER_01", "lib")))
import sim_display  # noqa: E402,F401
for m in ("keypad", "usb_cdc"):
    sys.modules[m] = types.SimpleNamespace()
sys.modules["adafruit_hid"] = types.SimpleNamespace()
sys.modules["adafruit_hid.keycode"] = types.SimpleNamespace(Keycode=types.SimpleNamespace())

from ember import clock, app as APP  # noqa: E402

ok = True


def check(name, cond, info=""):
    global ok
    print(("ok   " if cond else "FAIL ") + name, info)
    ok &= bool(cond)


shown = []
scr = types.SimpleNamespace(show_list=lambda title, lines: shown.append(title), press=lambda k, on: None)
km = types.SimpleNamespace(layer=lambda i: "layer%d" % i, SECRET=[])
a = types.SimpleNamespace(locked=False, mode=APP.NORMAL, np_view=None, tool_view=None, index=0, km=km, layer=None,
                          extras=types.SimpleNamespace(alarm_at=None), screen=scr, dirty=False, b_down=False, b_used=False,
                          b_at=clock.now(), cfg={"encoder_reverse": False}, held=[None] * 8, down_at=[None] * 8,
                          sounds=lambda s: False, messages=[])
for name in ("show", "key", "turn", "button_held", "run_tool", "release_all", "button"):
    if hasattr(APP.App, name):
        setattr(a, name, getattr(APP.App, name).__get__(a))
a.message = lambda title, lines, ms=0: (a.messages.append(title), setattr(a, "mode", APP.MESSAGE))
a.actions = types.SimpleNamespace(release=lambda x: None, tap=lambda *x: a.messages.append("TAPPED"))

a.run_tool("tool", "lock")
check("lock: the lock screen", a.locked and a.mode == APP.LOCKED and shown[-1] == "LOCKED")
a.key(0, True, clock.now())
check("a key does nothing", "TAPPED" not in a.messages and a.mode == APP.LOCKED)
a.turn(1, clock.now())
check("a turn does nothing", a.mode == APP.LOCKED)
shown.clear()
a.show(2)                                       # a save's reload / the end of a sync / a message timing out
check("the layer view asked for: still the lock screen", a.locked and a.mode == APP.LOCKED and shown == ["LOCKED"] and a.index == 2)
a.message("SAVED", ["x"])
a.show()
check("after a message: the lock screen again", a.mode == APP.LOCKED and shown[-1] == "LOCKED")
a.b_at, a.b_used = clock.now(), False
a.show = lambda index=None: shown.append("LAYER" if not a.locked else "LOCKED")     # (the full layer view: not stood in for)
a.button_held(clock.add(a.b_at, 1000))
check("held 1 s: still locked", a.locked)
a.button_held(clock.add(a.b_at, APP.UNLOCK))
check("held 3 s: unlocked, the layer view", not a.locked and "UNLOCKED" in a.messages and shown[-1] == "LAYER")
print("all passed" if ok else "SOME FAILED")
sys.exit(0 if ok else 1)
