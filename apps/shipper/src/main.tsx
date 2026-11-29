import { StrictMode } from 'react'
import ReactDOM from 'react-dom/client'
import { RouterProvider, createRouter } from '@tanstack/react-router'
import './index.css'
import { ThemeProvider } from '@/components/theme-provider'
import { Toaster } from '@/components/ui/sonner'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

// Import the generated route tree
import { routeTree } from './routeTree.gen'
import { ConvexProvider, ConvexReactClient } from "convex/react";
import { ConvexBetterAuthProvider } from "@convex-dev/better-auth/react";
import { enableGuestStorage } from "./lib/store";
import { authClient } from "./lib/auth-client";
const convexUrl = import.meta.env.VITE_CONVEX_URL as string | undefined;
const convex = new ConvexReactClient(convexUrl || window.location.origin);
if (!convexUrl) enableGuestStorage();

// Create a new router instance
const router = createRouter({ routeTree, basepath: import.meta.env.BASE_URL })

const queryClient = new QueryClient()

// Register the router instance for type safety
declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

// Render the app
const rootElement = document.getElementById('root')!
if (!rootElement.innerHTML) {
  const root = ReactDOM.createRoot(rootElement)
  const app = (
      <StrictMode>
      <QueryClientProvider client={queryClient}>
      <ThemeProvider defaultTheme="dark" storageKey="vite-ui-theme">
        <RouterProvider router={router} />
        <Toaster />
      </ThemeProvider>
      </QueryClientProvider>
    </StrictMode>
  );
  root.render(convexUrl
    ? <ConvexBetterAuthProvider client={convex} authClient={authClient}>{app}</ConvexBetterAuthProvider>
    : <ConvexProvider client={convex}>{app}</ConvexProvider>
  )
}