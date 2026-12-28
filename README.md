# nrycreatives2portfolio

Personal design portfolio with a Firebase-authenticated admin and Neon-backed content and project images.

## Project interactions

Visitors can like projects, share a direct project link, and post public comments. Likes are remembered per browser, comments appear immediately, and each browser is limited to five comments per ten minutes.

## Local setup

Install dependencies with `npm install`. Set `DATABASE_URL_UNPOOLED` in `.env.local`, then run `npm run migrate:neon` to create the Neon tables. The Neon `projects` Function and Object Storage bucket are managed by `neon.ts`.