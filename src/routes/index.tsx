import { useEffect } from 'react'
import { createFileRoute } from '@tanstack/react-router'

import { ChatRoom } from '@/components/chat/chat-room'
import { Landing } from '@/components/chat/landing'
import { Waiting } from '@/components/chat/waiting'
import type { ChatState } from '@/lib/chat-types'
import { useChat } from '@/lib/use-chat'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  const controls = useChat()
  const { state } = controls
  useTitleAlert(state)

  if (state.status === 'chatting')
    return (
      <ChatRoom key={state.chat.id} chat={state.chat} controls={controls} />
    )
  if (state.status === 'waiting')
    return (
      <Waiting
        online={state.online}
        offline={controls.offline}
        onCancel={() => void controls.leave()}
      />
    )
  return <Landing notice={controls.notice} onStart={controls.join} />
}

/** Flags news in the tab title while the tab is in the background. */
function useTitleAlert(state: ChatState) {
  const chat = state.status === 'chatting' ? state.chat : null
  const lastTheirs = chat?.messages.filter((m) => !m.mine).at(-1)?.id

  useEffect(() => {
    if (!chat?.id || !document.hidden) return
    const original = document.title
    document.title = chat.ended
      ? 'Chat ended · Elsewhere'
      : lastTheirs
        ? 'New message · Elsewhere'
        : 'Someone’s here · Elsewhere'
    const restore = () => {
      if (!document.hidden) document.title = original
    }
    document.addEventListener('visibilitychange', restore)
    return () => {
      document.removeEventListener('visibilitychange', restore)
      document.title = original
    }
  }, [chat?.id, chat?.ended, lastTheirs])
}
