MY LIFE HQ - PRIVATE PERSONAL APP STARTER

WHAT THIS FIRST VERSION DOES
- Responsive dashboard for phone and computer.
- Personal vision-board goals with categories, reasons, and next actions.
- Task capture, due dates, completion, and deletion.
- Quick notes with automatic saving.
- Export and clear local data.
- Installable PWA shell.

IMPORTANT PRIVACY / STORAGE NOTES
- Goals, tasks, and notes are saved in localStorage in the browser on the device.
- They are not synced between your phone and computer yet.
- They are not backed up to a cloud database.
- Export your data from Settings before clearing browser data or changing devices.
- Do not put sensitive information in this prototype.

GOOGLE INTEGRATION
Google Calendar is NOT connected in this starter. The app currently includes the connection screen and intended sync behavior only.
To connect Google Calendar safely, we must create a Google Cloud project, enable the Calendar API, configure an OAuth client for the deployed app origin, and have you authorize access. Never paste your Google password or OAuth client secret into chat.
Google Tasks is a separate API and can be added after Calendar.
A Google Calendar embed is a simpler alternative, but it does not provide the same editable two-way integration.

IPHONE INSTALLATION
1. Deploy the app to a secure HTTPS host (for example, a static hosting service with a free tier).
2. Open the deployed URL in Safari on your iPhone.
3. Tap Share > Add to Home Screen.
4. Open it from the new home-screen icon.

NOTIFICATIONS
This starter does not yet send phone notifications. iOS web push has requirements: iOS/iPadOS 16.4+, installation to the Home Screen, user permission, a push subscription, and a server-side push sender. We should add this only after the calendar connection and hosting are configured. Free hosting tiers and quotas can change.

FREE HOSTING
The files can be hosted as a static site on a free tier, subject to provider limits and terms. GitHub Pages is one possible option. If using a public repository, remember that the app's source code is public even though the locally stored personal data is not included in it.
