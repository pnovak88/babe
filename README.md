# Baby Diary

```sh
docker compose up --build -d
```

Open [localhost:8090](http://localhost:8090). On a phone connected to the same network, open the host computer's IP address on port 8090.

On the **Overview**, log a feeding or diaper change with the current time or enter the time manually. Each activity has its own timeline for the last 24 hours. In **Charts**, choose a date range and expand a day to see its timeline. In **Records**, you can change an entry's activity type or time, or delete it.

To switch between Czech and English, open the flag menu in the header and choose a flag. The browser remembers your choice.

SQLite stores the data in the named Docker volume `diary-data`. Running `docker compose down` keeps the volume. To add an activity type, update the list in `src/activities.ts`.

The app has one shared diary and no user accounts. Anyone with access to the app can view, edit, or delete records.
