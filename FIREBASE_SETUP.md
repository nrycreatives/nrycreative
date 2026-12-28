# Firebase setup

The site uses Firebase Authentication for admin sign-in, Firestore for portfolio content, and Cloud Storage for project images. Firebase web configuration is public; access is controlled by the rules in this folder.

1. In Firebase Console, enable **Authentication → Email/Password**, create the admin account, and add your deployed site domain under **Authentication → Settings → Authorized domains**.
2. Create the Firestore database and Storage bucket for `portfolio-4c7f6`.
3. Deploy the included security rules from this folder with the Firebase CLI:

   ```sh
   firebase deploy --only firestore:rules,storage
   ```

4. In **Authentication → Users**, copy the admin account UID. In Firestore, create `admins/{UID}` with the boolean field `enabled: true`. Do not create a public admin signup flow.
5. Serve the site over localhost or HTTPS (ES modules do not run from `file://`). Sign in to `admin-login.html`; if `portfolio/current` is missing, the first admin visit initializes it from this site's browser cache or the sample defaults. Import a JSON backup if your previous edits were saved under a different origin.

Portfolio content and uploaded project images are shared through Firebase. Continue exporting JSON backups as a separate recovery copy.
