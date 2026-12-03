# Deployment and four-device check

Use Lovable publish; same-origin functions avoid separate ports and CORS. Cloud connection public environment is committed; private service credentials are managed by Lovable, never copied into code. The installed app requires HTTPS. Offline support uses the PWA skill's generated worker and is never registered in editor/preview contexts.

Four-player manual test:

1. Open the app in four isolated browser profiles/private contexts, or four different devices. Private tabs within one shared private session can share storage; use separate contexts for independent seats.
2. Create room as host, enter name and keep default settings. Copy the code.
3. Join from the other three contexts with different names.
4. Mark every seat ready; host starts.
5. Verify four balances of ₹4990 and pot ₹40. Only the current player can confirm a legal chaal or pack.
6. Take turns packing three seats. Host confirms remaining player; total chips remain ₹20000.
7. Start next round. Boot pot returns to ₹40; balances carry over.
8. Refresh one device; it restores its seat. Review game history.

Automated verification performed: 17 pure-engine tests and starter routing test; a Playwright four-context game covering real create/join/ready/start/pack/settlement/next/refresh. 360×640 and 412×915 layout checked. This is not the requested socket integration suite or a full adversarial security audit.

PWA limitation: generated production sw.js was not available in the sandbox output at verification. Offline support needs a published-domain install/update/offline test; do not treat it as verified yet.
