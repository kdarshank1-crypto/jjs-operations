# Demonstration guide

Open the [hosted demo](https://jjs-operations.vercel.app) or run [JJS Operations locally](http://127.0.0.1:3000) and choose a portal. The **Demo mode** label and header role selector identify the shared fictional workspace. In the hosted demo, changes stay in the current browser. Use **Admin → Settings → Reset demo data** or a fresh private window to start over. Use the upper navigation in the admin and client portals and the bottom navigation on the worker's mobile view.

## Show a full cleaning cycle

1. Open the **Admin Portal** and select **New schedule**.
2. Choose **Meridian University**, **Main Lobby**, and **Amir Hakim**. Name the duty. Choose today’s weekday, with a start of **11:00** and a deadline of **11:50** if the demo clock is at its initial 11:20. Optionally add a later session.
3. Switch to **Worker Portal**. Open the generated duty under **Ready to work**. Use the browser camera or select **Use sample photo**. Select **Begin cleaning**, capture the after image, then choose **Submit for review**.
4. Switch to **Admin Portal** and open **Approvals**. Open the submission and approve both images, or reject with feedback. Use the worker view to submit a corrected attempt after rejection.
5. Switch to **Client Portal**, open **Cleaning tasks**, filter by **Verified**, and open the task. Both approved images appear there.

## Show deadlines and complaints

- In **Settings**, advance the demo clock past a known deadline, for example from 11:20 to 12:01. Look for the deadline alert in Admin Notifications. Worker submissions still work and store lateness.
- From **Client Portal**, choose **Report an issue**. Select **Meridian University**, **Main Lobby** and a category, then describe the issue. Admin can inspect the suggested association, correct it and assign corrective cleaning. Choose Amir for the default worker account. Approving the corrective submission resolves the complaint for the client.
- In **Admin → Settings**, run **Simulate photo cleanup**. Clear date filters in **Cleaning tasks**, search by date or use the worker history to find the older Meridian Main Lobby task. Its review remains and the expired image shows the retention message.

## Show the roster patterns

In **Admin → Duty roster**, select **Weekly** and filter by **Aster Business Centre** or **Pioneer Industrial Park**. Use the following weekdays to see generated work. The office has two pantry sessions, washroom duties on individual floors and afternoon stairs, with breaks left open. The industrial roster includes lobby work, separate warehouses and a waste collection round. Open an employee record and use **Explore worker portal** to inspect the roster as that fictional worker.

## Mobile walkthrough

Use a narrow browser viewport to show large task actions, status indicators and the bottom menu. Local loopback is a secure browser context for camera access, even without HTTPS. A phone needs a reachable HTTPS staging address and confirmed camera permission. Open **Profile** for phone installation instructions. Demo notifications appear in the in-app center.
