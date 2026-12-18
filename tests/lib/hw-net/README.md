# tests/lib/hw-net: HW's network test helpers, copied unchanged (P9.1)

Copied from Hardware-IDE (read only) at HEAD `ea1e27327b3bafe4411ac9d209694634782709a5`; `git diff 51796b6 HEAD` over these files and over core/net-part.js, hwregs.js, NETWORK.md is empty, so they match the vendored core (vendor/hw-core, pin 51796b6).
Nothing here is edited. vendor/hw-core, tools/pin.mjs and PINS.json are not touched (docs/parts/P9.1.md 5).

| File here | Origin in Hardware-IDE | sha256 |
|---|---|---|
| app/link-host.js | app/link-host.js | 5a8006b1257aa3096c9ec59ad98c9539b6bc44d6156db7eb84645fea37751fff |
| app/web-host.js | app/web-host.js | ec915d11ecd8e0eeccb9adfe24ecc628cc6709120fb9cc1ffd460224f8fc557b |
| tests/net-lib.mjs | tests/net-lib.mjs | eced3c80738aaec106eac15189375168968464d11f4579dcb916e6db61b29872 |
| tests/link.mjs | tests/link.mjs (reference only: it needs HW's rom-ext and cannot run here; P9.2's `station` helper is rewritten in tests/lib/p92.mjs) | c5591c85d8f7622123b832ee0a2c14e216fa1d7b705c45c2334af471fe2e81a9 |
| core/net-part.js | (not a copy) a one-line re-export of vendor/hw-core/core/net-part.js, so that the relative imports `../core/net-part.js` of the files above meet the same module instance (`PENDING` is a Symbol) | - |

Layout is HW's (app/, tests/, core/) so the relative imports resolve. The files are read only through tests/lib/p91.mjs (the helpers of the p91 and p92 units); a unit never imports them.
