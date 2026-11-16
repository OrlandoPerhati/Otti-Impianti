# Ottoimpianti Job-Site Detail Update

This patch adds:

- Tappable job-site cards in Admin -> Job Sites
- Dynamic `/cantiere/[id]` detail screen
- Pull-to-refresh on job-site detail
- Overview, Workers, Hours, Materials, Reports, and Costs tabs
- Real Supabase queries for job-site workers and reports
- Approved-hours and approved-material-cost calculations
- English and Italian labels

## Install
Copy everything inside this update folder into your existing Ottoimpianti project root and choose **Replace All** when Windows asks.

Then restart Expo:

```powershell
Ctrl + C
npx.cmd expo start -c
```

No new npm packages are required.
