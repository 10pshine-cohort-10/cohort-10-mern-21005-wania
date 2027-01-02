# Paperly Frontend

Paperly is a web-based notes application that allows users to create, organize, edit, and manage their personal notes.

## Features

### Authentication
- User signup and login
- Password visibility toggle
- Protected routes for authenticated users
- Automatic redirection after successful login

### Notes Management
- Create, edit, and delete notes
- Rich text note editor with formatting options
- Custom note tags
- Multiple note colors and paper styles
- Mark notes as favourites or pinned
- Move notes to Trash
- Restore or permanently delete trashed notes
- Pagination for active and trashed notes

### User Interface
- Dashboard with recent notes
- Dedicated views for all notes, favourites, pinned notes, and Trash
- Light and dark themes
- User profile page
- Responsive interface

## Technologies Used

- React.js
- TypeScript
- React Router
- CSS
- Lucide React
- Jest
- React Testing Library

## Setup

1. Open the `frontend` folder in your terminal.
2. Install the dependencies:

   ```bash
   npm install
   ```

3. Start the development server:

   ```bash
   npm run dev
   ```

4. Open the local URL displayed in the terminal (usually `http://localhost:5173`).

## Build

Build the frontend application:

```bash
npm run build
```

The production-ready files are generated in the `dist` directory.

## Testing

Run the frontend tests:

```bash
npm test
```

Generate a test coverage report:

```bash
npm test -- --coverage
```

## Linting

Check the frontend code for linting issues:

```bash
npm run lint
```