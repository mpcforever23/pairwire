# DarkEngine for Android

The phone app for the **DarkEngine V3.0** MT5 robot (liquidity traps, 3 targets per signal).

Five pages:
- **Home**: balance, today / week / month, the live trap with entry, SL, TP1, TP2, TP3 and the current price, results per target, risk gauge and switches.
- **Traps**: every chart that runs V3.0, with its buy-side and sell-side liquidity and its last signal.
- **News**: the economic calendar from MT5 and world news.
- **Alerts**: one alert per trap, targets reached, stop losses, rejected trades and connection problems.
- **History**: day / week / month, results per target, closed traps and the PDF report.

Every push to `main` builds a new APK. Open **Releases**, then **DarkEngine app (latest)**, and download **DarkEngine.apk**.

## How it gets data
The DarkEngine V3.0 EA sends its account to the app's Firebase database. Type the app email and password in the EA inputs. Accounts of older DarkEngine versions are not shown; only their news predictions are used while they run.

## Alerts
- With the app open, alerts arrive within seconds.
- With the app closed, `www/runners/background.js` runs about every 15 minutes (Android's minimum).
- Set Battery for DarkEngine to **Unrestricted** for the most reliable alerts.

Support: chokalamiles@gmail.com
