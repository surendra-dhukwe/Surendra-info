# Surendra-info — Professional Portfolio

A responsive personal portfolio with a MongoDB database and a password-protected editor.

## Requirements
- Node.js 18 or newer
- MongoDB Community Server running locally, or a MongoDB Atlas connection string

## Setup (Windows)
1. Extract the `Surendra-info.zip` folder.
2. Open the folder in VS Code.
3. Open Terminal in that folder and run:
   ```bash
   npm install
   ```
4. Copy `.env.example` and rename the copy to `.env`.
5. In `.env`, set `MONGODB_URI`. For local MongoDB, the default is:
   `mongodb://127.0.0.1:27017/surendra_info`
6. Keep the provided admin password or change `ADMIN_PASSWORD` to your preferred password.
7. Change `JWT_SECRET` to a long random secret before deployment.
8. Start MongoDB, then run:
   ```bash
   npm run dev
   ```
   or:
   ```bash
   npm start
   ```
9. Open `http://localhost:3000`.

## Editor access
- At the bottom-right, click the small ✦ button **3 times within about 1.2 seconds**.
- Enter the admin password.
- Edit Personal, Career, and Projects sections.
- Use **Add** to create entries and **Delete** to remove entries.
- Upload profile and website images (JPG, PNG, WEBP, GIF; max 5 MB each).
- Press **Save changes**.

## Contact links
Add your phone, WhatsApp, Gmail, GitHub and website details in the editor. They appear at the bottom of the public portfolio.

## MongoDB
The application automatically creates a `profiles` collection and an initial blank profile when first opened. The password is not stored in MongoDB.

## Security notes before publishing online
- Use HTTPS.
- Set `NODE_ENV=production`.
- Use a strong unique `JWT_SECRET` and keep `.env` private.
- Do not commit `.env` or uploaded personal images to a public Git repository.
- The 3-click sequence only hides the editor entry point; it is not the security mechanism. Password verification and editor API authorization happen on the server.
- For a public production deployment, configure a persistent upload volume or object storage for images, and consider CSRF protection and an external session store.
"# Surendra-info" 
