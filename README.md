<div align="center">

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/logo-dark.png">
  <img src="docs/logo-light.png" alt="PetPals" width="260">
</picture>

Sitters, walkers, groomers, trainers and vet clinics near you.<br>
Book in one place, and the money is held until the job is done.

[Features](#features) &nbsp;·&nbsp; [Cabinets](#five-cabinets-one-system) &nbsp;·&nbsp; [Booking](#how-a-booking-works) &nbsp;·&nbsp; [Try it](#try-it) &nbsp;·&nbsp; [Tech](#tech)

<br>

<img src="docs/screenshots/home.webp" alt="PetPals home page with the search for pet services" width="100%">

</div>

> [!NOTE]
> **Portfolio project.** This is a working front end without a backend yet: all data lives in the browser (localStorage),
> so every visitor gets their own demo world with accounts, bookings, chats and payments. No real money moves.

## Features

<table>
  <tr>
    <td width="50%" valign="top"><b>🔎 Search that adapts</b><br>Place, dates, pet, budget and distance change with the service.</td>
    <td width="50%" valign="top"><b>📍 Live radar</b><br>Who is nearby, for how much, and who is free today.</td>
  </tr>
  <tr>
    <td valign="top"><b>💬 Requests and offers</b><br>Describe what you need, and providers nearby send their price.</td>
    <td valign="top"><b>🔒 Protected payments</b><br>The price is held on the card until the owner confirms the job.</td>
  </tr>
  <tr>
    <td valign="top"><b>✅ Shared checklists</b><br>The sitter ticks off food, walks and medication, and the owner sees the time.</td>
    <td valign="top"><b>🗂️ Chat with a dossier</b><br>The order, time, place and payment stay beside the conversation.</td>
  </tr>
  <tr>
    <td valign="top"><b>🏠 Privacy</b><br>A sitter's home is shown only roughly (~300 m) before a booking.</td>
    <td valign="top"><b>🌍 Five languages</b><br>English, Finnish, Swedish, Russian and Ukrainian, on desktop and mobile.</td>
  </tr>
</table>

<img src="docs/screenshots/nearby.webp" alt="Radar of providers nearby beside a list with prices and ratings" width="100%">

## Five cabinets, one system

Each role has its own workspace, built around how that job really works.

### 🐶 Pet owner

The whole day on one screen: a calendar for all pets, and a list of everything that waits for a decision.

<img src="docs/screenshots/owner.webp" alt="Pet owner's overview" width="100%">

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/sitter.webp" alt="Sitter's board with a daily checklist">
      <h4>🏡 Sitter and walker</h4>
      Who is staying, who arrives next, and a checklist for every day.
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/groomer.webp" alt="Groomer's price menu by pet size">
      <h4>✂️ Groomer</h4>
      A price menu by pet size, appointments, and client cards with allergies and notes.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/trainer.webp" alt="Trainer's students on a course track">
      <h4>🎓 Dog trainer</h4>
      Every dog moves along its course. Groups, sessions and homework included.
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/vet.webp" alt="Vet clinic's board with five stages">
      <h4>🩺 Vet clinic</h4>
      A live board from the first question to the bill, with a price estimate before the visit.
    </td>
  </tr>
</table>

## How a booking works

### Sitters, walkers, groomers and trainers

```mermaid
%%{init: {"sequence": {"mirrorActors": false}}}%%
sequenceDiagram
    autonumber
    participant O as 🐶 Owner
    participant P as 🐾 PetPals
    participant S as 🤝 Provider

    O->>P: Posts a request
    P->>S: Shows it to matching providers nearby
    S->>P: Sends an offer with a price
    P->>O: Collects the offers to compare
    O->>P: Chooses one offer
    Note over P: The price is held on the owner's card
    P->>S: Adds the booking to the calendar
    S->>P: Does the job and marks it done
    P->>O: Asks to confirm

    alt Everything went well
        O->>P: Confirms, or 48 hours pass
        P->>S: Releases the money to the provider
        O->>P: Leaves a review
    else Something went wrong
        O->>P: Reports a problem
        Note over P: The money stays frozen until it is resolved
    end
```

- **Direct offer:** an owner can also offer the job to one chosen provider. The price is held when the provider accepts.
- **Grooming:** the salon can suggest several free times. The owner picks one, and the salon confirms it.

### Vet clinics

A visit has no fixed price in advance, so clinics work with an estimate:

```mermaid
flowchart LR
    A["Owner describes<br/>the problem"] --> B["Clinic sends an estimate<br/>and free times"]
    B --> C["Owner books a time"]
    C --> D["Visit"]
    D --> E["Final bill"]
```

The owner chooses how to pay. **Online**, the top of the estimate is held on the card, the final bill is charged and the rest is released.
**At the clinic**, the owner pays on the spot and confirms the sum in the app.

<img src="docs/screenshots/chat.webp" alt="Chat with an offer card and the order's details beside it" width="100%">

## On the phone

<p align="center"><img src="docs/screenshots/mobile.webp" alt="Three mobile screens: search, services and joining as a provider" width="720"></p>

## Try it

You need [Node.js](https://nodejs.org/) 18 or newer.

```bash
npm install
npm run dev        # http://localhost:5173
```

On the login page open **Test accounts**, click one and sign in. The password for all of them is `petpals2026`.

| Account | Role | Cabinet |
|---|---|---|
| Anna Kim | 🐶 Pet owner | `/dashboard` |
| Sofia L. | 🏡 Sitter | `/sitter` |
| Mia T. · Fluff & Shine | ✂️ Groomer | `/groomer` |
| Lena P. | 🎓 Dog trainer | `/trainer` |
| GreenPaw Vet Clinic | 🩺 Vet clinic | `/vet` |

> [!TIP]
> Sign in as Anna and book someone, then sign in as that provider: the same booking is there, seen from the other side.
> A button on the login page rebuilds the demo world from scratch.

## Tech

**React 18 · Vite 5 · React Router 6 · lucide-react**, with plain CSS and no UI framework.

- **Addresses:** OpenStreetMap Nominatim. Optional: a [Digitransit](https://digitransit.fi/en/developers/) key in `.env.local`
  gives better Finnish addresses (see [`.env.example`](.env.example)).
- **Exchange rates:** open.er-api.com, cached for 6 hours, with built-in fallback rates.
- **Photos:** [Unsplash](https://unsplash.com/).

```bash
npm run build      # production build → dist/
npm run preview    # serve the build
```

## Structure

<details>
<summary><b>Show the folders</b></summary>

```
src/
  App.jsx               routes
  i18n/                 translations (5 languages)
  components/           shared UI: modals, chat parts, address picker, icons
  lib/                  data and rules: market (requests, offers, chats), payments, vet, users, demo world
  pages/
    Home, Login, Signup
    dashboard/          pet owner        /dashboard/*
    provider/           sitter           /sitter/*    (also the shell of the vet cabinet)
    groomer/            groomer          /groomer/*
    trainer/            dog trainer      /trainer/*
    vet/                vet clinic       /vet/*
    account/            profile, password, account deletion
  styles/
docs/screenshots/       images for this page
presentation/           project presentation (PowerPoint)
```

</details>

## What's next

- **Backend:** Node.js and PostgreSQL. First real accounts and passwords, then bookings, chats, card payments, e-mail and file storage.
  Passwords in this version are only a demo hash in the browser.
- **More in one place:** pet shops, vet pharmacies, pet taxi, handmade goods for pets, and fenced dog forests for rent.

🖼️ A visual tour of the project: [`presentation/PetPals-Presentation.pptx`](presentation/PetPals-Presentation.pptx)

## License

© 2026 Khrystyna Petriienko. All rights reserved. The code is published for viewing only.
