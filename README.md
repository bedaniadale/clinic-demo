# ClinicCare

Scheduling, patient charts, prescriptions and billing for a clinic with several doctors.
This is a working demo: it runs entirely in the browser with made-up patients, so you can click
anything.

![The clinic calendar, with a column for each doctor](screenshots/thumbnail-1600x900.png)

## Try it

The page opens on today's calendar with a full day of appointments. A short guide at the top walks
through one visit:

1. Check in Marisol Aquino.
2. Start her visit as the doctor, then write the note and prescription. She is allergic to
   penicillin, so the usual antibiotic brings up a warning and a safe swap.
3. Go back to the front desk and take the payment.

Also worth a look:

- Drag an appointment to another time or doctor, or click a free time to book.
- Switch between the front desk and any doctor from the menu at the top right.
- Open **Online booking** to see the page patients use. Bookings land on the calendar.
- Download a prescription as a PDF, or put the waiting room screen on a second display.

**Reset demo** puts everything back.

## What is simulated

Texts, emails, calls, card and GCash payments and the vitals monitor are simulated. Nothing is sent
and no money moves. What you enter stays in your own browser and starts fresh the next day. It is a
demo, not medical software, so please do not enter real patient details.

## Run it yourself

You need Node 18 or newer.

```
npm install
npm run dev
```

Then open http://localhost:5183. `npm run build` checks the types and writes the finished site to
`dist`, which any static host can serve. On Vercel, the Vite preset works with no extra settings.

## How it is built

React, TypeScript, Vite and Tailwind CSS. There is no server.

| Folder | What is in it |
| --- | --- |
| `src/pages` | One file for each screen |
| `src/components` | Calendar, booking, visit, chart and billing parts |
| `src/lib` | The rules: free times, allergies, vitals limits, reminders, bills, PDF |
| `src/data` | Sample patients, medicines and visit templates |
| `src/store` | App state, saved in the browser |

Photo sources and licences are in [CREDITS.md](CREDITS.md).
