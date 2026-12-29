# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.

## Realtime and push notifications

Set `VITE_API_URL` to the backend API base URL, including `/api`. The frontend
uses SSE for non-chat notifications and Socket.IO for chat. Web push registration
requires the Firebase web configuration variables used by the app and
`VITE_FIREBASE_VAPID_KEY`. After sign-in, the app explains why chat push
notifications are useful and requests browser permission only after the user
chooses Enable. Once permission is granted, the device token is registered via
the authenticated `POST /api/profile/me/fcm-token` route. Foreground messages
are displayed as system notifications; background messages are displayed by
the Firebase messaging service worker.
