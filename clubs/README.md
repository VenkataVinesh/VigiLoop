# Plugging in another club

1. Copy `example-club.json`: name, official web addresses, brand wording, announcement feeds (RSS, https). The feeds are
   used only by the older `/api/v1/trends` endpoints, which the web app no longer shows. The Agency trends page
   reads `backend/intel/sources.json`; edit that file to change its sources.
2. Set `CLUB_PROFILE=clubs/your-club.json` and a separate `VIGILOOP_DB`, then start the API. One deployment per
   club: reports, warnings and the staff queue stay separate.
3. Its members use the same web app, or the club's own site calls the API ([backend/README.md](../backend/README.md)).

Not built yet: sharing campaigns between clubs, club branding and wording in the web app (it still names TCS),
and rules for further languages.
