# Foreground guidance

Create one `guidance(route)` cursor per route and feed it confirmed `Progress` from the journey. Replace the cursor on reroute. Display the returned instruction, speak it once when `announce` is true and voice is enabled, and clear guidance and cancel speech on an absent result. The browser starts muted. Enabling voice reads the current instruction. Recenter fits the latest fix without animation.

The limited graph has geometry and segment lengths. A heading change of at least 35° gives a turn cue and 165° gives a turnaround. These heuristics can mistake a bend for a junction. The voice threshold is 50 m for both modes. Check these choices on foot and by bicycle before broader release. Browser tests simulate GPS and speech. Verify actual voice availability, pronunciation, screen reader announcements and prompt timing on physical devices.

Both shells grant location and speech independently from the registered manifest. Device permission and user voice opt-in still apply. Inside the jitter margin, two consecutive tracking fixes projected onto the destination within ten seconds confirm arrival. At a turnaround, a fix at the waypoint can establish the return leg once the heading reverses. Closure checks cover every segment still ahead, including repeated traversals.
