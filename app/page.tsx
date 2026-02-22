'use client'

import React, { useState, useEffect, useRef, useCallback } from 'react'
import { callAIAgent, extractText } from '@/lib/aiAgent'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { HiPlus, HiChevronLeft, HiChevronRight, HiChevronDown, HiOutlineChat, HiOutlineTrash, HiOutlineRefresh, HiMenuAlt2 } from 'react-icons/hi'
import { IoSend } from 'react-icons/io5'

// ---- Constants ----
const CHAT_AGENT_ID = '699b678fefd91aca1f09f691'
const STORAGE_KEY = 'simplchat_conversations'

const STARTER_PROMPTS = [
  'What can you help me with?',
  'Explain quantum computing simply',
  'Write a short poem about coding',
  'What are the best practices for React?',
]

const SAMPLE_CONVERSATIONS: Conversation[] = [
  {
    id: 'sample-1',
    title: 'React best practices',
    messages: [
      { id: 's1-m1', role: 'user', content: 'What are the best practices for React?', timestamp: new Date(Date.now() - 3600000).toISOString(), status: 'sent' },
      { id: 's1-m2', role: 'assistant', content: '**React Best Practices:**\n\n1. **Use Functional Components** - Prefer hooks over class components for cleaner code\n2. **Keep Components Small** - Each component should do one thing well\n3. **Use Keys Properly** - Always provide stable, unique keys for list items\n4. **Memoize Expensive Computations** - Use `useMemo` and `useCallback` to avoid unnecessary recalculations\n5. **Lift State Up** - Share state by moving it to the closest common ancestor\n\n- Avoid direct DOM manipulation\n- Use TypeScript for type safety\n- Write unit tests for critical components', timestamp: new Date(Date.now() - 3500000).toISOString(), status: 'sent' },
    ],
    createdAt: new Date(Date.now() - 3600000).toISOString(),
    updatedAt: new Date(Date.now() - 3500000).toISOString(),
  },
  {
    id: 'sample-2',
    title: 'Quantum computing explanation',
    messages: [
      { id: 's2-m1', role: 'user', content: 'Explain quantum computing simply', timestamp: new Date(Date.now() - 7200000).toISOString(), status: 'sent' },
      { id: 's2-m2', role: 'assistant', content: 'Think of a regular computer like a light switch -- it can be either **on** or **off** (1 or 0). That is a "bit."\n\nA quantum computer uses **qubits** instead. A qubit can be on, off, or -- here is the magic -- **both at the same time** (called superposition).\n\nThis means a quantum computer can explore many possibilities simultaneously rather than one at a time, making it extraordinarily powerful for certain problems like:\n\n- Breaking complex codes\n- Simulating molecules for drug discovery\n- Optimizing logistics and supply chains\n\nHowever, quantum computers are not better at everything. They excel at specific types of problems that involve searching through huge numbers of possibilities.', timestamp: new Date(Date.now() - 7100000).toISOString(), status: 'sent' },
    ],
    createdAt: new Date(Date.now() - 7200000).toISOString(),
    updatedAt: new Date(Date.now() - 7100000).toISOString(),
  },
  {
    id: 'sample-3',
    title: 'A poem about coding',
    messages: [
      { id: 's3-m1', role: 'user', content: 'Write a short poem about coding', timestamp: new Date(Date.now() - 86400000).toISOString(), status: 'sent' },
      { id: 's3-m2', role: 'assistant', content: '### Lines of Light\n\nIn silence, fingers find the keys,\nA world of logic, built with ease.\nEach bracket paired, each function named,\nA puzzle solved, a bug reclaimed.\n\nThe cursor blinks, the code compiles,\nThrough errors faced and countless trials.\nFrom nothing, something starts to grow --\nA craft that only coders know.', timestamp: new Date(Date.now() - 86300000).toISOString(), status: 'sent' },
    ],
    createdAt: new Date(Date.now() - 86400000).toISOString(),
    updatedAt: new Date(Date.now() - 86300000).toISOString(),
  },
]

// ---- Types ----
interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: string
  status: 'sending' | 'sent' | 'error'
}

interface Conversation {
  id: string
  title: string
  messages: Message[]
  createdAt: string
  updatedAt: string
}

// ---- Utility: generate unique ID ----
function genId(): string {
  return 'id-' + Math.random().toString(36).slice(2, 11) + '-' + Date.now().toString(36)
}

// ---- Utility: relative time ----
function relativeTime(isoStr: string): string {
  const now = Date.now()
  const then = new Date(isoStr).getTime()
  const diff = now - then
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  if (days < 7) return `${days}d ago`
  return new Date(isoStr).toLocaleDateString()
}

// ---- Utility: format timestamp for tooltip ----
function formatTimestamp(isoStr: string): string {
  try {
    return new Date(isoStr).toLocaleString()
  } catch {
    return ''
  }
}

// ---- Markdown renderer ----
function formatInline(text: string): React.ReactNode {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) {
    const codeParts = text.split(/`(.*?)`/g)
    if (codeParts.length === 1) return text
    return (
      <>
        {codeParts.map((part, i) =>
          i % 2 === 1 ? (
            <code key={i} className="px-1 py-0.5 rounded bg-muted text-xs font-mono">{part}</code>
          ) : (
            <React.Fragment key={i}>{part}</React.Fragment>
          )
        )}
      </>
    )
  }
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <strong key={i} className="font-semibold">{part}</strong>
        ) : (
          <React.Fragment key={i}>{formatInline(part)}</React.Fragment>
        )
      )}
    </>
  )
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-1.5">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return <h4 key={i} className="font-semibold text-sm mt-3 mb-1">{line.slice(4)}</h4>
        if (line.startsWith('## '))
          return <h3 key={i} className="font-semibold text-base mt-3 mb-1">{line.slice(3)}</h3>
        if (line.startsWith('# '))
          return <h2 key={i} className="font-bold text-lg mt-4 mb-2">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* '))
          return <li key={i} className="ml-4 list-disc text-sm">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line))
          return <li key={i} className="ml-4 list-decimal text-sm">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm leading-relaxed">{formatInline(line)}</p>
      })}
    </div>
  )
}

// ---- localStorage helpers ----
function loadConversations(): Conversation[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function saveConversations(conversations: Conversation[]) {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations))
  } catch {
    // storage full or unavailable
  }
}

// ---- ErrorBoundary ----
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button
              onClick={() => this.setState({ hasError: false, error: '' })}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm"
            >
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ---- Typing Indicator ----
function TypingIndicator() {
  return (
    <div className="flex items-start gap-3 message-enter">
      <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center flex-shrink-0">
        <HiOutlineChat className="w-4 h-4 text-muted-foreground" />
      </div>
      <div className="px-4 py-3 rounded-2xl rounded-tl-sm bg-card border border-border shadow-sm">
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-muted-foreground typing-dot" />
          <span className="w-2 h-2 rounded-full bg-muted-foreground typing-dot" />
          <span className="w-2 h-2 rounded-full bg-muted-foreground typing-dot" />
        </div>
      </div>
    </div>
  )
}

// ---- Empty State ----
function EmptyState({ onPromptClick }: { onPromptClick: (prompt: string) => void }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center px-6 py-12 h-full">
      <div className="w-16 h-16 rounded-2xl bg-muted flex items-center justify-center mb-6">
        <HiOutlineChat className="w-8 h-8 text-muted-foreground" />
      </div>
      <h2 className="text-xl font-semibold text-foreground mb-2" style={{ letterSpacing: '-0.01em' }}>
        Start a conversation
      </h2>
      <p className="text-sm text-muted-foreground mb-8 max-w-sm text-center" style={{ lineHeight: '1.55' }}>
        Ask me anything. I can help with questions, creative writing, explanations, and more.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-lg">
        {STARTER_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            onClick={() => onPromptClick(prompt)}
            className="text-left px-4 py-3 rounded-xl border border-border bg-card/75 backdrop-blur-md hover:bg-accent hover:border-accent transition-all duration-200 text-sm text-foreground shadow-sm"
            style={{ lineHeight: '1.55' }}
          >
            {prompt}
          </button>
        ))}
      </div>
    </div>
  )
}

// ---- Message Bubble ----
function MessageBubble({
  message,
  onRetry,
}: {
  message: Message
  onRetry?: () => void
}) {
  const isUser = message.role === 'user'

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <div className={cn('flex items-start gap-3 message-enter', isUser ? 'flex-row-reverse' : 'flex-row')}>
            {!isUser && (
              <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center flex-shrink-0 mt-0.5">
                <HiOutlineChat className="w-4 h-4 text-muted-foreground" />
              </div>
            )}
            <div className="max-w-[75%] relative group">
              <div
                className={cn(
                  'px-4 py-2.5 rounded-2xl shadow-sm',
                  isUser
                    ? 'bg-primary text-primary-foreground rounded-tr-sm'
                    : 'bg-card border border-border text-card-foreground rounded-tl-sm'
                )}
              >
                {isUser ? (
                  <p className="text-sm whitespace-pre-wrap" style={{ lineHeight: '1.55' }}>{message.content}</p>
                ) : (
                  renderMarkdown(message.content)
                )}
              </div>
              {message.status === 'sending' && (
                <span className="text-xs text-muted-foreground mt-1 block text-right">Sending...</span>
              )}
              {message.status === 'error' && onRetry && (
                <button
                  onClick={onRetry}
                  className="flex items-center gap-1 text-xs text-destructive mt-1 hover:underline"
                >
                  <HiOutlineRefresh className="w-3 h-3" />
                  Failed to send - tap to retry
                </button>
              )}
            </div>
          </div>
        </TooltipTrigger>
        <TooltipContent side={isUser ? 'left' : 'right'}>
          <p className="text-xs">{formatTimestamp(message.timestamp)}</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}

// ---- Sidebar Conversation Item ----
function ConversationItem({
  conversation,
  isActive,
  onClick,
  onDelete,
}: {
  conversation: Conversation
  isActive: boolean
  onClick: () => void
  onDelete: () => void
}) {
  const preview = conversation.title || 'New conversation'

  return (
    <div
      onClick={onClick}
      className={cn(
        'group flex items-center gap-3 px-3 py-2.5 rounded-xl cursor-pointer transition-all duration-200',
        isActive
          ? 'bg-accent text-accent-foreground'
          : 'hover:bg-accent/50 text-foreground'
      )}
    >
      <HiOutlineChat className="w-4 h-4 text-muted-foreground flex-shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate">{preview}</p>
        <p className="text-xs text-muted-foreground">{relativeTime(conversation.updatedAt)}</p>
      </div>
      <button
        onClick={(e) => {
          e.stopPropagation()
          onDelete()
        }}
        className="opacity-0 group-hover:opacity-100 p-1 rounded-md hover:bg-destructive/10 transition-all duration-200"
        aria-label="Delete conversation"
      >
        <HiOutlineTrash className="w-3.5 h-3.5 text-muted-foreground hover:text-destructive" />
      </button>
    </div>
  )
}

// ---- Sidebar Content (shared between desktop and mobile sheet) ----
function SidebarInner({
  conversations,
  activeId,
  onSelect,
  onDelete,
  onNewChat,
}: {
  conversations: Conversation[]
  activeId: string | null
  onSelect: (id: string) => void
  onDelete: (id: string) => void
  onNewChat: () => void
}) {
  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-4 py-4">
        <h1 className="text-lg font-semibold tracking-tight text-foreground" style={{ letterSpacing: '-0.01em' }}>SimplChat</h1>
        <Button variant="ghost" size="icon" onClick={onNewChat} aria-label="New chat" className="h-8 w-8">
          <HiPlus className="w-4 h-4" />
        </Button>
      </div>
      <Separator />
      <ScrollArea className="flex-1 px-2 py-2">
        {conversations.length === 0 ? (
          <div className="px-3 py-8 text-center">
            <p className="text-xs text-muted-foreground">No conversations yet</p>
          </div>
        ) : (
          <div className="space-y-1">
            {conversations.map((conv) => (
              <ConversationItem
                key={conv.id}
                conversation={conv}
                isActive={activeId === conv.id}
                onClick={() => onSelect(conv.id)}
                onDelete={() => onDelete(conv.id)}
              />
            ))}
          </div>
        )}
      </ScrollArea>
      <Separator />
      <div className="px-4 py-3">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <div className="w-2 h-2 rounded-full bg-green-500" />
          <span>Chat Agent</span>
          <span className="text-muted-foreground/50">|</span>
          <span className="truncate font-mono text-[10px]">{CHAT_AGENT_ID.slice(0, 12)}...</span>
        </div>
      </div>
    </div>
  )
}

// ---- Main Page ----
export default function Page() {
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [activeConvId, setActiveConvId] = useState<string | null>(null)
  const [inputValue, setInputValue] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false)
  const [showSampleData, setShowSampleData] = useState(false)
  const [showScrollBtn, setShowScrollBtn] = useState(false)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const [mounted, setMounted] = useState(false)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const messagesContainerRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // Load from localStorage on mount
  useEffect(() => {
    setMounted(true)
    const loaded = loadConversations()
    if (loaded.length > 0) {
      setConversations(loaded)
      setActiveConvId(loaded[0]?.id ?? null)
    }
  }, [])

  // Save to localStorage on changes
  useEffect(() => {
    if (!mounted) return
    if (!showSampleData) {
      saveConversations(conversations)
    }
  }, [conversations, mounted, showSampleData])

  // Get displayed conversations (real or sample)
  const displayedConversations = showSampleData ? SAMPLE_CONVERSATIONS : conversations

  // Active conversation
  const activeConv = displayedConversations.find((c) => c.id === activeConvId) ?? null

  // Auto-scroll to bottom on new messages
  const currentMsgCount = Array.isArray(activeConv?.messages) ? activeConv.messages.length : 0
  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [currentMsgCount, isLoading])

  // Scroll detection for "scroll to bottom" button
  const handleScroll = useCallback(() => {
    const container = messagesContainerRef.current
    if (!container) return
    const { scrollTop, scrollHeight, clientHeight } = container
    setShowScrollBtn(scrollHeight - scrollTop - clientHeight > 100)
  }, [])

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [])

  // Auto-resize textarea
  const adjustTextareaHeight = useCallback(() => {
    const ta = textareaRef.current
    if (!ta) return
    ta.style.height = 'auto'
    ta.style.height = Math.min(ta.scrollHeight, 160) + 'px'
  }, [])

  // Create new conversation
  const createNewChat = useCallback(() => {
    if (showSampleData) return
    const newConv: Conversation = {
      id: genId(),
      title: '',
      messages: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    setConversations((prev) => [newConv, ...prev])
    setActiveConvId(newConv.id)
    setInputValue('')
    setMobileSheetOpen(false)
  }, [showSampleData])

  // Select conversation
  const selectConversation = useCallback((id: string) => {
    setActiveConvId(id)
    setMobileSheetOpen(false)
  }, [])

  // Delete conversation
  const deleteConversation = useCallback((id: string) => {
    if (showSampleData) return
    setConversations((prev) => {
      const filtered = prev.filter((c) => c.id !== id)
      return filtered
    })
    if (id === activeConvId) {
      setActiveConvId((prevId) => {
        const remaining = conversations.filter((c) => c.id !== id)
        return remaining[0]?.id ?? null
      })
    }
  }, [activeConvId, showSampleData, conversations])

  // Send message
  const sendMessage = useCallback(async (text: string) => {
    if (!text.trim() || isLoading || showSampleData) return

    let convId = activeConvId
    const now = new Date().toISOString()

    // Create conversation if none active
    if (!convId) {
      const newConv: Conversation = {
        id: genId(),
        title: text.trim().slice(0, 40),
        messages: [],
        createdAt: now,
        updatedAt: now,
      }
      convId = newConv.id
      setConversations((prev) => [newConv, ...prev])
      setActiveConvId(convId)
    }

    const userMsgId = genId()
    const userMsg: Message = {
      id: userMsgId,
      role: 'user',
      content: text.trim(),
      timestamp: now,
      status: 'sending',
    }

    const capturedConvId = convId

    // Add user message
    setConversations((prev) =>
      prev.map((c) => {
        if (c.id !== capturedConvId) return c
        const title = c.title || text.trim().slice(0, 40)
        return {
          ...c,
          title,
          messages: [...c.messages, userMsg],
          updatedAt: now,
        }
      })
    )

    setInputValue('')
    setIsLoading(true)
    setActiveAgentId(CHAT_AGENT_ID)

    // Reset textarea height
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
    }

    try {
      const result = await callAIAgent(text.trim(), CHAT_AGENT_ID, {
        session_id: capturedConvId,
      })

      const responseNow = new Date().toISOString()

      if (result.success) {
        const agentMessage = result?.response?.result?.message
        const responseText = agentMessage || extractText(result.response) || 'No response received.'

        const assistantMsg: Message = {
          id: genId(),
          role: 'assistant',
          content: responseText,
          timestamp: responseNow,
          status: 'sent',
        }

        setConversations((prev) =>
          prev.map((c) => {
            if (c.id !== capturedConvId) return c
            return {
              ...c,
              messages: c.messages.map((m) =>
                m.id === userMsgId ? { ...m, status: 'sent' as const } : m
              ).concat(assistantMsg),
              updatedAt: responseNow,
            }
          })
        )
      } else {
        setConversations((prev) =>
          prev.map((c) => {
            if (c.id !== capturedConvId) return c
            return {
              ...c,
              messages: c.messages.map((m) =>
                m.id === userMsgId ? { ...m, status: 'error' as const } : m
              ),
            }
          })
        )
      }
    } catch {
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== capturedConvId) return c
          return {
            ...c,
            messages: c.messages.map((m) =>
              m.id === userMsgId ? { ...m, status: 'error' as const } : m
            ),
          }
        })
      )
    } finally {
      setIsLoading(false)
      setActiveAgentId(null)
    }
  }, [activeConvId, isLoading, showSampleData])

  // Retry failed message
  const retryMessage = useCallback((message: Message) => {
    if (!activeConvId || showSampleData) return
    const retryContent = message.content
    setConversations((prev) =>
      prev.map((c) => {
        if (c.id !== activeConvId) return c
        return {
          ...c,
          messages: c.messages.filter((m) => m.id !== message.id),
        }
      })
    )
    // Use setTimeout to let state update before re-sending
    setTimeout(() => {
      sendMessage(retryContent)
    }, 50)
  }, [activeConvId, sendMessage, showSampleData])

  // Handle key down in textarea
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault()
        sendMessage(inputValue)
      }
    },
    [inputValue, sendMessage]
  )

  // Toggle sample data
  const handleToggleSampleData = useCallback((checked: boolean) => {
    setShowSampleData(checked)
    if (checked) {
      setActiveConvId(SAMPLE_CONVERSATIONS[0]?.id ?? null)
    } else {
      const loaded = loadConversations()
      setConversations(loaded)
      setActiveConvId(loaded[0]?.id ?? null)
    }
  }, [])

  const activeMessages = Array.isArray(activeConv?.messages) ? activeConv.messages : []

  return (
    <ErrorBoundary>
      <div
        className="min-h-screen h-screen flex overflow-hidden bg-background text-foreground"
        style={{
          background: 'linear-gradient(135deg, hsl(0 0% 99%) 0%, hsl(210 10% 98%) 35%, hsl(0 0% 98%) 70%, hsl(220 8% 99%) 100%)',
          letterSpacing: '-0.01em',
        }}
      >
        {/* Desktop Sidebar */}
        <div
          className={cn(
            'hidden md:flex flex-col border-r border-border transition-all duration-300 flex-shrink-0',
            sidebarOpen ? 'w-72' : 'w-0 overflow-hidden border-r-0'
          )}
          style={{
            backdropFilter: 'blur(16px)',
            background: 'rgba(255, 255, 255, 0.75)',
          }}
        >
          {sidebarOpen && (
            <SidebarInner
              conversations={displayedConversations}
              activeId={activeConvId}
              onSelect={selectConversation}
              onDelete={deleteConversation}
              onNewChat={createNewChat}
            />
          )}
        </div>

        {/* Main Chat Area */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Chat Header */}
          <header className="flex items-center gap-3 px-4 py-3 border-b border-border flex-shrink-0" style={{ backdropFilter: 'blur(16px)', background: 'rgba(255, 255, 255, 0.6)' }}>
            {/* Mobile menu */}
            <Sheet open={mobileSheetOpen} onOpenChange={setMobileSheetOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="md:hidden h-8 w-8">
                  <HiMenuAlt2 className="w-5 h-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="p-0 w-72">
                <SheetHeader className="sr-only">
                  <SheetTitle>Navigation</SheetTitle>
                </SheetHeader>
                <SidebarInner
                  conversations={displayedConversations}
                  activeId={activeConvId}
                  onSelect={selectConversation}
                  onDelete={deleteConversation}
                  onNewChat={createNewChat}
                />
              </SheetContent>
            </Sheet>

            {/* Desktop sidebar toggle */}
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSidebarOpen((prev) => !prev)}
              className="hidden md:flex h-8 w-8"
              aria-label="Toggle sidebar"
            >
              {sidebarOpen ? <HiChevronLeft className="w-4 h-4" /> : <HiChevronRight className="w-4 h-4" />}
            </Button>

            <div className="flex-1 min-w-0">
              <h2 className="text-sm font-medium truncate text-foreground">
                {activeConv?.title || 'New conversation'}
              </h2>
              {activeAgentId && (
                <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse inline-block" />
                  Agent responding...
                </p>
              )}
            </div>

            {/* Sample Data Toggle */}
            <div className="flex items-center gap-2">
              <label htmlFor="sample-toggle" className="text-xs text-muted-foreground whitespace-nowrap hidden sm:inline">
                Sample Data
              </label>
              <Switch
                id="sample-toggle"
                checked={showSampleData}
                onCheckedChange={handleToggleSampleData}
              />
            </div>
          </header>

          {/* Messages Area */}
          <div
            ref={messagesContainerRef}
            onScroll={handleScroll}
            className="flex-1 overflow-y-auto relative"
          >
            {activeMessages.length === 0 && !isLoading ? (
              <EmptyState onPromptClick={(prompt) => sendMessage(prompt)} />
            ) : (
              <div className="max-w-3xl mx-auto px-4 py-6 space-y-5">
                {activeMessages.map((msg) => (
                  <MessageBubble
                    key={msg.id}
                    message={msg}
                    onRetry={msg.status === 'error' ? () => retryMessage(msg) : undefined}
                  />
                ))}
                {isLoading && <TypingIndicator />}
                <div ref={messagesEndRef} />
              </div>
            )}

            {/* Scroll to bottom button */}
            {showScrollBtn && (
              <button
                onClick={scrollToBottom}
                className="absolute bottom-4 left-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-card border border-border shadow-md flex items-center justify-center hover:bg-accent transition-colors duration-200 z-10"
                aria-label="Scroll to bottom"
              >
                <HiChevronDown className="w-4 h-4 text-foreground" />
              </button>
            )}
          </div>

          {/* Input Area */}
          <div className="border-t border-border px-4 py-3 flex-shrink-0" style={{ backdropFilter: 'blur(16px)', background: 'rgba(255, 255, 255, 0.6)' }}>
            <div className="max-w-3xl mx-auto">
              <div className="flex items-end gap-2 bg-background border border-border rounded-2xl px-4 py-2 shadow-sm focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-1 transition-shadow duration-200">
                <textarea
                  ref={textareaRef}
                  value={inputValue}
                  onChange={(e) => {
                    setInputValue(e.target.value)
                    adjustTextareaHeight()
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder={showSampleData ? 'Turn off Sample Data to send messages' : 'Type a message...'}
                  disabled={isLoading || showSampleData}
                  rows={1}
                  className="flex-1 resize-none bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none py-1.5 max-h-40"
                  style={{ lineHeight: '1.55' }}
                />
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => sendMessage(inputValue)}
                  disabled={!inputValue.trim() || isLoading || showSampleData}
                  className={cn('h-8 w-8 rounded-xl flex-shrink-0 transition-colors duration-200', inputValue.trim() && !isLoading && !showSampleData ? 'bg-primary text-primary-foreground hover:bg-primary/90' : '')}
                  aria-label="Send message"
                >
                  <IoSend className="w-4 h-4" />
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground mt-2 text-center">
                Press Enter to send, Shift+Enter for a new line
              </p>
            </div>
          </div>
        </div>
      </div>
    </ErrorBoundary>
  )
}
