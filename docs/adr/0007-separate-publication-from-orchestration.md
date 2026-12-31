# Serve published data independently of the refresh job

The [Singapore refresh](../../pipelines/sync.py) is a single command that runs manually or on a schedule. [Source definitions](../../pipelines/network/sources.py) identify the inputs. The job writes validated, versioned files and atomically replaces `current.json` to select the active release.

The server reads this manifest without contacting the scheduler or upstream data providers. An interrupted job leaves the active release readable. The first release requires all public inputs. Subsequent refreshes can update independent sources while retaining the last valid files for failed sources. Related files such as the street index and place catalogue switch together. Each source keeps its own freshness and expiry policy.
