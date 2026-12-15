# DarkEngine for Android

The phone app for the **DarkEngine V2.0** MT5 robot (Wyckoff, 2H setups with the 4H override).

Five pages:
- **Home**: balance, equity, floating, today / week / month, the engine (risk gauge, total open risk, strategy switches, max positions per pair) and open trades.
- **Scanner**: every pair the EA scans, with its 2H and 4H Wyckoff phase and open positions.
- **News**: the full economic calendar from MT5 (never runs out), BUY / SELL predictions 10 minutes before high-impact releases with their right/wrong record, and world news.
- **Alerts**: trades opened, break-even moves, skipped trades (risk caps), predictions, closed trades.
- **History**: day / week / month results, closed trades and the PDF report.

Every push to `main` builds a new APK. Open the **Actions** tab, click the latest green run, and download **DarkEngine-APK** from the Artifacts section.

## How it gets data
The DarkEngine V2.0 EA sends each account's results, calendar, predictions and scanner to the app's Firebase database. Type the app email and password in the EA inputs.

## Alerts
- With the app open, alerts arrive within seconds.
- With the app closed, `www/runners/background.js` runs about every 15 minutes (Android's minimum). Predictions are scheduled for 10 minutes before each release.
- Set Battery for DarkEngine to **Unrestricted** for the most reliable alerts.

Support: chokalamiles@gmail.com
