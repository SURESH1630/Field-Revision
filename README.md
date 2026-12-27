# Field Revision

Inspect equipment offline, reconcile changes to a checklist and track repairs to completion.

An inspector records a **120 cm** workbench in a building with poor reception. While the inspection is waiting to upload, the supervisor changes the form to require metres and a photo. Field Revision accepts the original entry, shows **1.20 m** under the new rules and requests the missing photo. The inspector can finish the task without retyping the inspection.

## Run the packaged app

1. Extract the full release ZIP to a writable folder. Install Java 21 if needed.
2. On Windows, double-click **Start Field Revision.cmd**. On macOS or Linux, run `java -jar field-revision.jar` in that folder.
3. When the terminal shows **Started FieldRevision**, open [http://127.0.0.1:8080/](http://127.0.0.1:8080/). Keep the terminal open. Press Ctrl+C to stop.

The local database is in `data/`. Start from the same folder to keep your records. To upgrade an older release, stop it, back up the data folder and copy it into the new release folder before starting. Keep using the same browser and port for unsent work.

A source checkout needs the build steps below. It excludes the executable and all user data.

## Try the workflow

The Engineering Block sample contains six fictional records. The round menu can also create a blank desk, cabinet or workbench round.

1. Use a version 1 round. Open **Synced**, wait for **Offline access ready** and choose **Pause uploads**. This holds submissions on the device while supervisor actions stay online.
2. Choose **New inspection**, enter an ID, room and **120 cm** width. Select **Needs repair** and describe a fault. Leave out the photo, choose **Queue**, then reload the page.
3. Open **Checklist** and choose **Publish v2**. On first approval, set the password for the username `supervisor`. Publication is permanent within the round.
4. Resume uploads and open the inspection. It appears once with **1.20 m** and **Photo needed**. **History** keeps the original **120 cm** and the time the server accepted the record.
5. Add an image using **Use camera** or **Choose a photo**. The repair remains open. Choose **Close repair**, add a note and mark it repaired.
6. Review **Activity** or export the round as CSV. Each inspection also has a print action.

Use a new version 1 round to repeat the demonstration. Try an **Unknown** unit to see a supervisor review instead of an automatic conversion. An entry accepted before publication stays on its original version even if its upload is retried.

## Staff and privacy

The initial workspace runs in owner mode. Open the person icon and **Team access** to set up the supervisor before allowing anyone else access. If you already set an approval password in the original app, use it with the username `supervisor`. Keep that password safe. There is no email recovery flow.

| Role | Access |
| --- | --- |
| Supervisor | Create rounds, publish a checklist, resolve units, review all inspections, record repairs, and manage inspectors |
| Inspector | Read the assigned round, submit inspections and add evidence to their own records |

Use **Add inspector** to assign a username, password and one round. Test that account in a separate browser profile. An assignment change or disable action ends existing sessions. Sync work before a reassignment. Revoking online access cannot erase an already downloaded copy on a disconnected device.

Drafts and pending photos use IndexedDB. Signing out clears the visible snapshot but preserves unsent work for the same account. Use separate browser profiles on shared computers. Clearing site storage deletes pending work. Camera timestamps come from the device. A selected file records selection time and makes no claim about the original capture date.

This single-workspace release binds to loopback. Keep it private. Use an HTTPS reverse proxy, appropriate access controls, backups, rate limits and an operational review before any external deployment with real data.

## Build and test

Use JDK 21, Maven 3.9 and Node.js 24. From the project root run these commands in order.

```sh
cd web
npm ci
npm test
npm run build
cd ..
mvn clean verify
java -jar target/field-revision.jar
```

The Vite build creates a versioned offline shell. Maven packages that shell with the React client and Java API. For UI development, start the API on port 8080 and run `npm run dev` from `web/`. Check offline reopening against the packaged build.

For a local network-loss exercise, open the packaged app once, wait for offline readiness, stop Java and reload the same address. Save an inspection, restart the server and select **Sync now**. Keep the tab open for retries. Previously uploaded photos require the server.

### PostgreSQL

The default is embedded H2. To use PostgreSQL, provide `DB_URL` as a JDBC URL, `DB_USER` and `DB_PASSWORD`. For Docker Compose, put a unique database password in an untracked `.env` file as `DB_PASSWORD=your_value` and run `docker compose up --build`. Compose uses PostgreSQL 17 and a named data volume. Stop it with `docker compose down`.

The backend suite can use a fresh, disposable PostgreSQL database via `TEST_DB_URL`, `DB_USER` and `DB_PASSWORD`. Do not point tests at a live database. Tests create fixture accounts and inspections.

## How the system keeps the original

```mermaid
flowchart TD
    A[Device outbox] --> B{Existing inspection ID?}
    B -->|Same answers| C[Return first receipt]
    B -->|Changed answers| D[Flag conflict]
    B -->|New| E[Store original and accepted version]
    E --> F{Unit known?}
    F -->|No| G[Supervisor review]
    G --> H[Apply version rules]
    F -->|Yes| H
    H --> I[Request missing evidence]
    H --> J[Track repairs]
```

- The device assigns a stable inspection ID before upload. An interrupted request can retry with the same ID.
- The Java registry locks the round inside a transaction so submission and checklist publication have a defined order. It stores the original JSON and the accepted version. The displayed width is derived with decimal arithmetic.
- Photos use a separate upload ID. A retry cannot replace an existing image with different content. Closing a repair saves a separate note and timestamp.
- The API filters records by authenticated account and assignment. It checks evidence access on the server. The service worker caches application files and leaves API data out of its cache.

| Location | Responsibility |
| --- | --- |
| `web/src/` | React screens, device storage, sync, photo capture and status rules |
| `web/public/sw.js` | Offline navigation and cached application assets |
| `src/main/java/in/fieldrevision/` | Spring Boot endpoints, session handling, approval and transactional storage |
| `src/main/resources/schema.sql` | Database setup and additive upgrades |
| `web/tests/` and `src/test/` | Queue isolation, offline fallback, version changes, permissions, repairs and concurrent retries |
| `.github/workflows/checks.yml` | Build, database tests, Compose validation and JAR artifact |

The private hosted edition uses a separate server and database. Its records and credentials do not sync with the local installation.
