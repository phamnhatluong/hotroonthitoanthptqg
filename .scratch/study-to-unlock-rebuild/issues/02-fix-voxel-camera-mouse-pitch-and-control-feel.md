# 02: Fix Inverted Mouse Pitch and Unify 1st/3rd-Person Camera Controls

**What to build:** Fix the inverted vertical mouse aiming bug (`fix đảo chuột`) in the **Knowledge Realm** so moving the mouse forward/upward consistently tilts the camera sightline upward toward the sky in both 1st-person Pointer-Lock and 3rd-person orbit views (and touch-drag look on mobile), while adding persistent user controls for *"Đảo trục dọc chuột (Invert Y)"* and mouse sensitivity inside the in-game settings modal.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] With default settings (`Invert Y` off), negative vertical pointer movement (`movementY < 0`, pushing mouse upward) increases upward view elevation in both 1st-person Pointer-Lock and 3rd-person orbit camera modes.
- [ ] Positive vertical pointer movement (`movementY > 0`, pulling mouse downward) tilts the sightline downward toward the ground in both 1st-person and 3rd-person without camera clipping through solid terrain.
- [ ] Enabling *"Đảo trục dọc chuột (Invert Y)"* in the settings modal cleanly inverts vertical aiming across both camera perspectives and persists across reloads.
- [ ] Mouse look sensitivity slider adjusts horizontal and vertical rotation speed smoothly and persists in user preferences.
- [ ] Automated browser input tests assert exact camera pitch sign and sightline direction changes for upward and downward pointer deltas in both 1st-person and 3rd-person modes with `Invert Y` off and on.
