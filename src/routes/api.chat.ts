import { createFileRoute } from '@tanstack/react-router'

// The database client needs a connection string at import time, so the server
// module is loaded per request instead of with the route tree.
export const Route = createFileRoute('/api/chat')({
  server: {
    handlers: {
      GET: async () => {
        const { countOnline } = await import('@/server/chat')
        return Response.json(
          { online: await countOnline() },
          {
            headers: {
              'Cache-Control': 'no-store',
              'Netlify-CDN-Cache-Control': 'public, max-age=15',
            },
          },
        )
      },
      POST: async ({ request }) => {
        const { handleChat } = await import('@/server/chat')
        return handleChat(request)
      },
    },
  },
})
