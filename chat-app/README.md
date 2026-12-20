# Clarity — AI Study Partner

A Gemini-powered chatbot built with Express, EJS, the Vercel AI SDK, and MongoDB. It is the standalone Task 4 submission: the three required features are a system prompt, conversation memory, and a Gemini model selector.

## Task 4 features

- **System prompt:** configures Gemini as a friendly study and coding assistant through the `instructions` option in `generateText`.
- **Conversation memory:** loads earlier user prompts and assistant responses from MongoDB, converts them into the AI SDK `messages` format, and sends the full saved conversation with each new prompt.
- **Gemini model selector:** lets the user choose Gemini 3.8 Flash, Gemini 3.6 Flash, or Gemini 3.5 Flash-Lite. The server validates the selected model before calling Gemini.
- **Persistent history:** MongoDB stores prompts, replies, model IDs, and timestamps.
- **Chat interface:** responsive layout, Markdown answers, suggested prompts, send status, and a clear-conversation action.

## Tech stack

- Node.js 22.x
- Express 5 and EJS
- Vercel AI SDK (`ai`) and Google provider (`@ai-sdk/google`)
- MongoDB Atlas and Mongoose
- HTML, CSS, and browser JavaScript
- Marked and DOMPurify for displaying Markdown safely

## Project structure

```text
chat-app/
├── index.js
├── package.json
├── package-lock.json
├── .env.example
├── .gitignore
├── README.md
├── public/
│   ├── app.js
│   ├── global.css
│   └── markdown.css
└── views/
    └── home.ejs
```

## 1. Open the project in VS Code

1. Download and extract `chat-app.zip`.
2. In VS Code, choose **File → Open Folder**.
3. Select the extracted **chat-app** folder. Select the folder that directly contains `index.js` and `package.json` (do not open only its parent folder).
4. Open **Terminal → New Terminal**.

Install Node.js 22.x first if it is not already installed. Confirm it in the VS Code terminal:

```bash
node -v
npm -v
```

## 2. Create a MongoDB Atlas database

1. Open [MongoDB Atlas](https://www.mongodb.com/atlas/database) and sign in or create an account.
2. Create a project, then create a **Free (M0)** cluster if the option is available for your account and region.
3. In the project's **Database & Network Access** area, create a **Database User**. Save the username and password; these are database credentials, not your Atlas website login.
4. Under **IP Access List**, add your current IP address for local testing.
5. Open your cluster and select **Connect → Drivers** (or **Connect your application**). Choose Node.js and copy the connection string.
6. Replace the username and password placeholders. Add the database name `chat_app` after `.mongodb.net/`, before the query string. The final format will look like this:

```text
mongodb+srv://DB_USERNAME:DB_PASSWORD@cluster-name.xxxxx.mongodb.net/chat_app?retryWrites=true&w=majority
```

Use the exact hostname and query options Atlas gives you; the example above is only a format. If your password contains characters such as `@`, `#`, `/`, `?`, or `:`, URL-encode those characters before placing it in the URI.

The application creates its collection when the first chat is saved; you do not need to create a collection manually.

**Network-access note for Vercel:** Atlas must allow the deployment to connect. Vercel functions do not necessarily use one fixed outbound IP on every plan. Prefer a restricted/static egress IP configuration when your plan supports it. For a small student demo, some developers temporarily add `0.0.0.0/0` in Atlas IP Access List so the Vercel function can connect from changing IPs. This allows connections from anywhere and is less secure. Use a strong, unique database-user password with access limited to the `chat_app` database, never share the connection string, and remove the broad rule when you can use a restricted alternative.

## 3. Get a Gemini API key

1. Open [Google AI Studio](https://aistudio.google.com/).
2. Sign in with your Google account.
3. Open the **API keys** page and select **Create API key**.
4. Copy the key and keep it private. Do not put it in `public/app.js`, EJS, GitHub, or a screenshot.

Check the [Gemini model documentation](https://ai.google.dev/gemini-api/docs/models) for model availability and limits. API access, quotas, and billing conditions depend on Google's current account and project settings.

## 4. Configure the app locally

In the VS Code project root (the same folder as `index.js`):

1. Make a copy of `.env.example`.
2. Rename that copy to `.env` (make sure Windows has not named it `.env.txt`).
3. Open `.env` and enter your real values:

```env
GOOGLE_GENERATIVE_AI_API_KEY=PASTE_YOUR_GEMINI_KEY_HERE
MONGO_URI=mongodb+srv://DB_USERNAME:DB_PASSWORD@cluster-name.xxxxx.mongodb.net/chat_app?retryWrites=true&w=majority
```

Replace the sample text with your own key and Atlas connection string. Do not add quotation marks unless the value itself requires them. The `.gitignore` file excludes `.env`, so your secrets should not be pushed to GitHub.

Install dependencies:

```bash
npm install
```

Check JavaScript syntax:

```bash
npm run check
```

Start the local server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Send a message, refresh the page, and check that the previous conversation is still visible. Try another model from the selector. The `/healthz` route should return `{"status":"ok"}`.

To stop the local server, focus the terminal and press **Ctrl+C**.

## 5. Push the project to a new GitHub repository

Create a **new, empty GitHub repository named `chat-app`**. Do not use the existing WAD-324-TA repository for this submission.

In VS Code's terminal, make sure you are inside the folder containing `index.js` and `package.json`, then run these commands. Replace `YOUR_GITHUB_USERNAME` with your GitHub username:

```bash
git init
git add .
git commit -m "Complete Task 4 AI chat app"
git branch -M main
git remote add origin https://github.com/YOUR_GITHUB_USERNAME/chat-app.git
git push -u origin main
```

If Git says `remote origin already exists`, use this instead of the `git remote add` command:

```bash
git remote set-url origin https://github.com/YOUR_GITHUB_USERNAME/chat-app.git
```

Before pushing, check that `.env` is not listed by `git status`. Never commit API keys or database passwords.

## 6. Deploy on Vercel

1. Open [Vercel](https://vercel.com/) and sign in with GitHub.
2. Select **Add New → Project**.
3. Import the new **chat-app** repository.
4. Set the **Root Directory** to the repository root (usually `./`). This folder must contain `index.js` and `package.json` directly.
5. Vercel should detect the Express app. You normally do not need a custom build command or output directory for this project.
6. Before deploying, open the project's **Environment Variables** settings and add these two variables:

| Name | Value |
|---|---|
| `GOOGLE_GENERATIVE_AI_API_KEY` | Your Google AI Studio key |
| `MONGO_URI` | Your MongoDB Atlas connection string |

7. Enable them for **Production** and, if you will test preview deployments, **Preview** too.
8. Select **Deploy**. Vercel installs the packages and deploys the Express app.
9. Open the deployment URL. Test `https://YOUR-DEPLOYMENT.vercel.app/healthz` and confirm it shows `{"status":"ok"}`. Then open the home page and send a chat message to verify both Gemini and MongoDB.

If you add or change an environment variable after deployment, redeploy the project. Vercel applies environment-variable changes to new deployments, not to an already completed deployment.

## 7. Submission

After the site works, copy the production Vercel URL into the Google Sheet provided in the Task 4 PDF:

[Task 4 submission Google Sheet](https://docs.google.com/spreadsheets/d/1NIGykhw9zvBiQpLGQ9PvyXxsbxXWUHuWdIL4n81pjcU/edit?usp=sharing)

Also add the live URL to this README under **Live link** below, then push the README update to GitHub.

## Live link

`Not deployed yet — add your production Vercel URL here after deployment.`

## Important notes

- The submitted assignment version has one shared conversation history. Anyone who can access the deployed app can see and clear the saved chats. Do not use this public demo for private or sensitive conversations.
- The Clear Conversation action deletes every saved chat in this app's configured database, not just one browser session.
- A valid Gemini API key and reachable MongoDB Atlas cluster are both required for sending messages.
- If you change the selected model, that model is used for the new response. Older turns remain in the history.
