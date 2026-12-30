# Firebase setup

The site uses Firebase Authentication for administrator sign-in. Portfolio content and project images are stored in Neon. The Neon Function verifies Firebase ID tokens and authorizes administrators using `FIREBASE_ADMIN_UIDS`; the browser does not need a Firestore lookup.

1. In Firebase Console, enable **Authentication → Email/Password**, create the administrator account, and add your deployed site domain under **Authentication → Settings → Authorized domains**.
2. Copy the account UID from **Authentication → Users** into `FIREBASE_ADMIN_UIDS` in the Neon deployment environment. Separate multiple administrator UIDs with commas. Do not put this allowlist in browser code.
3. Deploy the Neon configuration and Function with the environment file containing `FIREBASE_ADMIN_UIDS`:

   ```sh
   neon deploy --env .env.local
   ```

4. Serve the site over localhost or HTTPS (ES modules do not run from `file://`) and sign in at `admin-login.html`. If the Neon portfolio record is missing, the first administrator visit can initialize it from a backup or this site's browser cache.

Continue exporting JSON backups as a separate recovery copy.
