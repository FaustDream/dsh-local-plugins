![Move a session into another workspace](preview.svg)

Cold sessions can be moved to another workspace or into a virtual group folder.
The durable session header, on-disk log directory and workspace membership are updated together.

A session is **cold** only when it is no longer resident in DSH's in-memory store. `list` marks every session as `running` (a turn is active), `resident` (task stopped but still loaded in memory), or `cold` (data only on disk). Only `cold` sessions can be moved.

If a session is `running`, use `freeze` to cancel its turn; then close its tab or disconnect to make it `cold`. Freezing alone does not make a session cold: DSH keeps a Session loaded until the fiber that created or resumed it unloads, which a third-party plugin cannot force.
