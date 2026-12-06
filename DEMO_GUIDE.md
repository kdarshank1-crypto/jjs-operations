# Demonstration guide

Open the [hosted demo](https://jjs-operations.vercel.app) or run [JJS Operations locally](http://127.0.0.1:3000) and choose a portal. The **Demo mode** label and header role selector identify the shared fictional workspace. In the hosted demo, changes stay in the current browser. Use **Admin → Settings → Reset demo data** or a fresh private window to start over. Use the upper navigation in the admin and client portals and the bottom navigation on the worker's mobile view.

## Show a full cleaning cycle

1. Open the **Admin Portal** and select **New schedule**.
2. Choose **Meridian University**, **Main Lobby**, and **Amir Hakim**. Name the duty. Choose today’s weekday, with a start of **11:00** and a deadline of **11:50** if the demo clock is at its initial 11:20. Optionally add a later session.
3. Switch to **Worker Portal** and tap **Start job** on the generated duty. Use the camera or **Use sample photo**. Tap **Begin cleaning**, add the after photo, then tap **Send and finish**. Tap **Next job** to move straight to another ready duty.
4. Open the completed task under **Supervisor → Cleaning tasks**. Use **Flag a cleaning issue** for follow-up. Admins can acknowledge the evidence.
5. In the **Client Portal**, open **Cleaning tasks** and filter by **Completed** to see the updated progress. New evidence is internal.

## Arrange a replacement

Open **Supervisor → Replacements**, select a worker with unfinished duties today, then choose an active replacement. The history records both workers and the affected duties. The recurring roster is kept. To try the resulting worker view, select **Explore worker portal** on the history entry.

## Check document renewals

In **Admin → Master employee list**, add a passport or permit expiry date. The **Notifications** inbox alerts the admin and supervisor 14 Malaysia calendar days before expiry, or on the next check if the date is entered during that window. A fresh demo includes sample reminders ready to show.

## Try complaint voice notes

Open **Complaints → Report an issue** as a client, admin, or supervisor. Select **Record voice note**, allow microphone access, then stop and preview it before sending. Staff can record separate instructions while assigning a corrective job or add them afterward. The assigned worker can play both clips under **Listen to the issue**. Staff recordings and internal complaints stay out of the client portal. Voice notes expire exactly 30 days after they are saved. The demo deletes expired audio from storage on its next check and keeps the written complaint.

## Show deadlines and complaints

- In **Settings**, advance the demo clock past a known deadline, for example from 11:20 to 12:01. Look for the deadline alert in Admin Notifications. Worker submissions still work and store lateness.
- From **Client Portal**, choose **Report an issue**. Select **Meridian University**, **Main Lobby** and a category, then describe the issue. Admin can inspect the suggested association, correct it and assign corrective cleaning. Choose Amir for the default worker account. Approving the corrective submission resolves the complaint for the client.
- In **Admin → Settings**, run **Simulate photo cleanup**. Clear date filters in **Cleaning tasks**, search by date or use the worker history to find the older Meridian Main Lobby task. Its review remains and the expired image shows the retention message.

## Show the roster patterns

In **Admin → Duty roster**, select **Weekly** and filter by **Aster Business Centre** or **Pioneer Industrial Park**. Use the following weekdays to see generated work. The office has two pantry sessions, washroom duties on individual floors and afternoon stairs, with breaks left open. The industrial roster includes lobby work, separate warehouses and a waste collection round. Open an employee record and use **Explore worker portal** to inspect the roster as that fictional worker.

## Mobile walkthrough

Use a narrow browser viewport to show large task actions, status indicators and the bottom menu. Local loopback is a secure browser context for camera access, even without HTTPS. A phone needs a reachable HTTPS staging address and confirmed camera permission. Open **Profile** for phone installation instructions. Demo notifications appear in the in-app center.
