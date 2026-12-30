# RED HOUSE - Cabin Management

A simple web app to manage cabin bookings at Red House, instead of noting
entry/exit times and payments manually on WhatsApp.

## What it does

- Dashboard showing all 10 cabins - free (green) or occupied (red),
  with a live timer and bill so far for occupied cabins
- New booking with customer name, age, mobile number, number of people
  and ID verification
- End booking generates the bill automatically from the time spent
- Charges can be changed from Settings (no need to edit code)
- Customer list with search and visit history
- Booking history with Today / Yesterday / Week / Month filters
- Payments page for pending bills (Cash / UPI / Other, Paid / Unpaid / Partial)
- Reports with daily, weekly and monthly collection, and CSV export

## Charges (default, editable in Settings)

- Rs. 300 for the first hour
- Rs. 100 for every extra 30 minutes
- 5 minutes grace period

## How to run

No installation or build step needed.

- Locally: open `index.html` in a browser.
- GitHub Pages: push this repo, then in the repo go to
  Settings > Pages > Deploy from branch > `main` / root.
- Vercel: import the repo and deploy as a static site (no framework preset).

## Demo note

The app starts with sample demo data (fictional customers and bookings)
so it can be shown to the owner. Data is saved in the browser's
localStorage only - it is not shared between devices. Use
Settings > Reset Demo Data to restore the sample data.

For real daily use across multiple devices, this would need a proper
backend/database and login, which can be added later.
