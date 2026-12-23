'use client'

import { useEffect, useRef, useState, type RefObject } from 'react'
import { useRouter } from 'next/navigation'
import { X, Send, Mic } from 'lucide-react'
import { useCart } from '@/lib/cart-context'
import { ChatMessage, Message } from './ChatMessage'
import type { ActionButton } from '@/lib/procurement-agent'
import { STATUS_LABEL, type OrderStatus } from '@/lib/app/orders'
import { ORDER_HISTORY, PREVIOUS_PRODUCTS, pageFor } from '@/lib/agent-shortcuts'
import { refineQuery } from '@/lib/agent-request'
import { formatUnitPrice } from '@/lib/agent-quantity'
import { AgentAvatar } from './AgentAvatar'


/**
 * Speaking to the agent (owner, 2026-12-05): the browser's own speech
 * recognition, in Hebrew, fills the input and sends it when the carpenter
 * stops talking. Set to false to grey the microphone out again.
 */
const VOICE_READY = true

/** What the carpenter sees when the browser could not listen. */
const VOICE_ERROR: Record<string, string> = {
  'not-allowed': 'אין גישה למיקרופון. אשרו גישה למיקרופון בהגדרות הדפדפן ונסו שוב.',
  'service-not-allowed': 'אין גישה למיקרופון. אשרו גישה למיקרופון בהגדרות הדפדפן ונסו שוב.',
  'audio-capture': 'לא נמצא מיקרופון במכשיר.',
  'no-speech': 'לא שמעתי כלום. לחצו על המיקרופון ודברו שוב.',
  network: 'זיהוי הדיבור לא זמין כרגע. כתבו לעוזר הרכש מה אתם צריכים.',
}

interface ChatContainerProps {
  isOpen: boolean
  onClose: () => void
  carpenterId: string
  onSearch?: (query: string) => void
  onNavigate?: (path: string) => void
  /** Filled with a way to ask the chat a question, for a search handed over from the search bar. */
  askRef?: RefObject<((query: string) => void) | null>
}

export function ChatContainer({ isOpen, onClose, carpenterId, onSearch, askRef }: ChatContainerProps) {
  const cart = useCart()
  const router = useRouter()
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isListening, setIsListening] = useState(false)
  // A line under the input about the microphone: unsupported browser, or why listening stopped
  const [voiceNote, setVoiceNote] = useState<string | null>(null)
  // After "שאלה לספק", the next message is the question for that supplier, not a search
  const [askingSupplier, setAskingSupplier] = useState<{ supplierId: string; supplierName: string; productId: string; productName: string } | null>(null)
  // The last search, so "ובלבן?" narrows it instead of starting over
  const lastQuery = useRef<string | null>(null)
  // The latest handleSend, for the speech callbacks set up once on mount
  const sendRef = useRef<((text: string) => void) | null>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const recognitionRef = useRef<any>(null)
  // The panel only renders once opened, so this never runs during server rendering
  const [canListen] = useState(() => typeof window !== 'undefined' && Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition))

  // Initialize Web Speech API
  useEffect(() => {
    if (!VOICE_READY) return
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (SpeechRecognition) {
      recognitionRef.current = new SpeechRecognition()
      recognitionRef.current.lang = 'he-IL'
      recognitionRef.current.continuous = false
      recognitionRef.current.interimResults = true

      // What was said, final once the browser is sure of it. When the
      // carpenter stops talking it is sent, so speaking needs no extra tap.
      let spoken = ''
      recognitionRef.current.onstart = () => {
        spoken = ''
        setVoiceNote(null)
        setIsListening(true)
      }
      recognitionRef.current.onerror = (event: { error: string }) => {
        // "aborted" is our own stop; anything else is worth a line
        if (event.error === 'aborted') return
        setVoiceNote(VOICE_ERROR[event.error] ?? 'זיהוי הדיבור נכשל. נסו שוב או כתבו את הבקשה.')
      }
      recognitionRef.current.onend = () => {
        setIsListening(false)
        const text = spoken.trim()
        spoken = ''
        if (text) sendRef.current?.(text)
      }

      recognitionRef.current.onresult = (event: any) => {
        let transcript = ''
        let final = ''
        for (let i = 0; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript
          if (event.results[i].isFinal) final += event.results[i][0].transcript
        }
        if (transcript) setInput(transcript)
        if (final) spoken = final
      }
    }
    // Stop listening when the panel goes away
    return () => recognitionRef.current?.abort?.()
  }, [])

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // Escape closes the panel
  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, onClose])

  const say =(content: string, actions?: ActionButton[]) => {
    const agentMessage: Message = {
      id: `${Date.now()}-${Math.random()}`,
      role: 'agent',
      content,
      timestamp: Date.now(),
      actions,
    }
    setMessages((prev) => [...prev, agentMessage])
  }

  // The button carries the product the agent showed, so the choice is resolved
  // here rather than sent back through search as the bare text "2"
  const handleOptionSelect = (action: ActionButton) => {
    setAskingSupplier(null)
    const number = action.action.replace('select-', '')
    const item = action.item

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: item ? `${number}) ${item.name_he}` : number,
      timestamp: Date.now(),
    }
    setMessages((prev) => [...prev, userMessage])

    const productPage: ActionButton = { label: 'לדף המוצר', action: 'open-page', value: `/app/product/${item?.id ?? action.value}` }

    if (!item) {
      say('למוצר הזה אין כרגע הצעה פעילה מספק, אז אי אפשר להזמין אותו מכאן.', action.value ? [productPage] : undefined)
      return
    }

    const pack = item.pack_qty && item.pack_qty > 1 ? ` · ${item.pack_label ?? 'חבילה'} ${item.pack_qty} ${item.unit}` : ''
    if (item.quote_only) {
      say(`${item.name_he}\nמחיר בהצעה מהספק${pack}\nספק: ${item.supplier_name}`, [
        { label: 'בקש הצעת מחיר', action: 'open-page', value: `/app/product/${item.id}?quote=1` },
        { label: 'שאלה לספק', action: 'contact-supplier', value: item.supplier_id, item },
      ])
      return
    }
    say(
      `${item.name_he}\n${formatUnitPrice(item.base_price_excl_vat, item.unit)} לפני מע״מ${pack}\nספק: ${item.supplier_name}\nכמות לעגלה: ${item.quantity} ${item.unit}`,
      [
        { label: '➕ הוסף לעגלה', action: 'add-to-cart', value: item.id, item },
        productPage,
        { label: 'שאלה לספק', action: 'contact-supplier', value: item.supplier_id, item },
      ]
    )
  }

  const handleAddToCart = (action: ActionButton) => {
    setAskingSupplier(null)
    const item = action.item
    if (!item) {
      say('לא הצלחתי להוסיף לעגלה — חסרים פרטי מחיר. נסה לחפש שוב.')
      return
    }
    if (item.quote_only) {
      say('את המוצר הזה מזמינים לפי הצעת מחיר מהספק.', [{ label: 'בקש הצעת מחיר', action: 'open-page', value: `/app/product/${item.id}?quote=1` }])
      return
    }
    const { quantity, ...line } = item
    cart.addItem({ ...line, name_en: '' }, quantity)
    say(`✅ הוספתי לעגלה: ${item.name_he}, ${quantity} ${item.unit}. אפשר לשנות כמות בעגלה.`, [{ label: 'לעגלה', action: 'open-page', value: '/app/order' }])
  }

  // An order sentence: every line the agent prepared, in one tap
  const handleAddAll = (action: ActionButton) => {
    setAskingSupplier(null)
    const items = (action.items ?? []).filter((item) => !item.quote_only)
    if (items.length === 0) return
    for (const { quantity, ...line } of items) cart.addItem({ ...line, name_en: '' }, quantity)
    say(
      `✅ הוספתי לעגלה ${items.length === 1 ? 'מוצר אחד' : `${items.length} מוצרים`}:\n${items.map((item) => `${item.name_he}, ${item.quantity} ${item.unit}`).join('\n')}\nאפשר לשנות כמויות בעגלה ולשלוח משם.`,
      [{ label: 'לעגלה', action: 'open-page', value: '/app/order' }]
    )
  }

  // The question itself comes as the next message, so the supplier gets the
  // carpenter's own words rather than a canned line
  const handleContactSupplier = (action: ActionButton) => {
    const item = action.item
    if (!item?.supplier_id) return
    const supplierName = item.supplier_name || 'הספק'
    setAskingSupplier({ supplierId: item.supplier_id, supplierName, productId: item.id, productName: item.name_he })
    say(`כתוב כאן את השאלה ל${supplierName} על ${item.name_he}, ואשלח לו אותה במייל עם הטלפון שלך. כדי לחזור לחיפוש כתוב "ביטול".`)
  }

  const sendQuestion = async (question: string) => {
    if (!askingSupplier) return
    const { supplierId, supplierName, productId } = askingSupplier
    if (/^ביטול$/.test(question)) {
      setAskingSupplier(null)
      say('בוטל. מה לחפש?')
      return
    }
    const failed = 'לא הצלחתי לשלוח את השאלה. נסה שוב בעוד רגע, או כתוב "ביטול".'
    const response = await fetch('/api/carpenter/contact-supplier', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ supplierId, action: 'inquiry', message: question.slice(0, 1000), productId }),
    }).catch(() => null)
    if (!response) {
      say(failed)
      return
    }
    if (response.ok) {
      setAskingSupplier(null)
      say(`✅ השאלה נשלחה ל${supplierName}. הוא יחזור אליך לטלפון או למייל.`)
      return
    }
    const { error } = (await response.json().catch(() => ({}))) as { error?: string }
    say(response.status === 429 && error ? error : failed)
  }

  const goTo = (path: string) => {
    onClose()
    router.push(path)
  }

  const handleOpenPage = (action: ActionButton) => {
    if (action.value) goTo(action.value)
  }

  // The search bar and the chat run the same search; this shows it in the catalogue
  const handleOpenCatalog = (action: ActionButton) => {
    if (!action.value) return
    goTo(`/app/catalog?q=${encodeURIComponent(action.value)}`)
  }

  const handleSend = async (text?: string) => {
    const userMessageText = (text ?? input).trim()
    if (!userMessageText) return

    // Add user message
    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: userMessageText,
      timestamp: Date.now(),
    }

    setMessages((prev) => [...prev, userMessage])
    setInput('')
    setIsLoading(true)

    try {
      if (askingSupplier) {
        await sendQuestion(userMessageText)
        return
      }

      if (PREVIOUS_PRODUCTS.test(userMessageText)) {
        const prevResponse = await fetch('/api/carpenter/previous-products')
        if (prevResponse.ok) {
          const { products } = (await prevResponse.json()) as { products: { product_id: string; product_name_he: string }[] }
          say(
            products.length > 0 ? 'אלה המוצרים מההזמנות האחרונות שלך:' : 'עוד לא שלחת הזמנות, אז אין לי מה להציע מפעם שעברה.',
            products.map((p) => ({ label: p.product_name_he, action: 'open-page', value: `/app/product/${p.product_id}` }))
          )
          return
        }
      }

      if (ORDER_HISTORY.test(userMessageText)) {
        const orderResponse = await fetch('/api/carpenter/orders')
        if (orderResponse.ok) {
          const { orders } = (await orderResponse.json()) as {
            orders: { short_number: number; status: OrderStatus; order_items: { product_name_he: string; quantity: number }[] }[]
          }
          const ordersText = orders
            .slice(0, 5)
            .map((order) => `#${order.short_number} · ${STATUS_LABEL[order.status] ?? order.status}\n${order.order_items.map((item) => `${item.product_name_he} ×${item.quantity}`).join(', ')}`)
            .join('\n\n')
          say(
            orders.length > 0 ? `ההזמנות האחרונות שלך:\n\n${ordersText}` : 'עוד לא שלחת הזמנות.',
            [{ label: 'לכל ההזמנות', action: 'open-page', value: '/app/orders' }]
          )
          return
        }
      }

      const page = pageFor(userMessageText)
      if (page) {
        goTo(page)
        return
      }

      // Call agent API for product search
      const query = refineQuery(lastQuery.current, userMessageText) ?? userMessageText
      lastQuery.current = query
      const response = await fetch('/api/carpenter/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: query }),
      })

      // Signed out: the agent is for registered carpenters, so invite them in
      if (response.status === 401) {
        setMessages((prev) => [
          ...prev,
          {
            id: (Date.now() + 1).toString(),
            role: 'agent',
            content: 'כדי לחפש עם עוזר הרכש ולראות מחירים צריך להירשם. ההרשמה חינמית ולוקחת דקה.',
            timestamp: Date.now(),
            actions: [{ label: 'כניסה / הרשמה', action: 'open-page', value: '/join' }],
          },
        ])
        return
      }

      if (!response.ok) {
        throw new Error('החיפוש לא הצליח כרגע. נסה שוב בעוד רגע.')
      }

      const data = await response.json()

      if (!data.success) {
        throw new Error(data.message || 'חיפוש נכשל')
      }

      // Use structured actions from backend
      const agentMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'agent',
        content: data.message,
        timestamp: Date.now(),
        actions: (data.actions ?? []) as ActionButton[],
      }

      setMessages((prev) => [...prev, agentMessage])
    } catch (error) {
      console.error('Chat error:', error)
      const errorMessage: Message = {
        id: (Date.now() + 2).toString(),
        role: 'agent',
        content: error instanceof Error ? error.message : 'קרתה שגיאה בחיפוש',
        timestamp: Date.now(),
      }
      setMessages((prev) => [...prev, errorMessage])
    } finally {
      setIsLoading(false)
    }
  }

  // Lets the shell hand over a search from the search bar, asked like a typed message
  useEffect(() => {
    sendRef.current = (text) => void handleSend(text)
    if (!askRef) return
    askRef.current = (query) => void handleSend(query)
  })

  const toggleVoice = () => {
    if (!recognitionRef.current) return
    if (isListening) {
      recognitionRef.current.stop()
      return
    }
    try {
      recognitionRef.current.start()
    } catch {
      // start() throws if a previous session has not finished closing
      setVoiceNote('המיקרופון עדיין נסגר. נסו שוב בעוד רגע.')
    }
  }

  if (!isOpen) return null

  return (
    // Phone: a sheet from the bottom. Desktop: a panel on the far side from the
    // sidebar, so the catalogue stays readable next to it
    <div className="fixed inset-0 z-50 bg-black/40 md:bg-black/20" onClick={onClose}>
      <div
        role="dialog"
        aria-label="עוזר הרכש של נגרים B2B"
        className="absolute inset-x-0 bottom-0 flex max-h-[80vh] flex-col rounded-t-2xl bg-white shadow-2xl md:inset-x-auto md:end-0 md:top-0 md:h-dvh md:max-h-none md:w-[420px] md:rounded-none md:rounded-s-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <AgentAvatar size={40} />
            <div>
              <h2 className="font-bold leading-tight text-slate-900">עוזר הרכש של נגרים B2B</h2>
              <p className="text-xs text-slate-500">מוצא מוצרים ועונה על שאלות על האתר</p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="סגור"
            className="p-1 hover:bg-slate-100 rounded-lg transition"
          >
            <X size={20} />
          </button>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center pt-6 text-center">
              <AgentAvatar size={88} />
              <p className="mt-3 font-bold text-slate-900">שלום, אני עוזר הרכש של נגרים B2B</p>
              <p className="mt-1 max-w-[300px] text-sm text-slate-600">
                אצלי מחפשים מוצר ומכינים עגלה, בודקים הזמנה או הצעת מחיר, ושואלים על כל דבר באתר.
              </p>
            </div>
          ) : (
            messages.map((msg) => (
              <ChatMessage
                key={msg.id}
                message={msg}
                onOptionSelect={handleOptionSelect}
                onAddToCart={handleAddToCart}
                onContactSupplier={handleContactSupplier}
                onOpenCatalog={handleOpenCatalog}
                onOpenPage={handleOpenPage}
                onAddAll={handleAddAll}
                onAsk={(action) => action.value && void handleSend(action.value)}
              />
            ))
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input */}
        <div className="border-t border-slate-200 p-3 space-y-2">
          <div className="flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && handleSend()}
              placeholder="מוצר, הזמנה או שאלה על האתר"
              className="flex-1 px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              disabled={isLoading}
            />
            {VOICE_READY && canListen ? (
            <button
              onClick={toggleVoice}
              aria-label={isListening ? 'עצור הקלטה' : 'דבר במקום להקליד'}
              className={`p-2 rounded-lg transition ${
                isListening ? 'bg-red-500 text-white' : 'bg-slate-200 text-slate-700'
              }`}
              disabled={isLoading}
            >
              <Mic size={20} />
            </button>
            ) : (
            <button
              onClick={() =>
                setVoiceNote(
                  VOICE_READY
                    ? 'הדפדפן הזה לא תומך בדיבור. נסו ב־Chrome או ב־Safari, או כתבו לעוזר הרכש.'
                    : 'הזמנה בקול בפיתוח. בינתיים כתבו לעוזר הרכש מה אתם צריכים.',
                )
              }
              aria-label={VOICE_READY ? 'דיבור לא נתמך בדפדפן הזה' : 'הזמנה בקול: בפיתוח'}
              className="p-2 rounded-lg bg-slate-100 text-slate-400 transition"
            >
              <Mic size={20} />
            </button>
            )}
            <button
              onClick={() => handleSend()}
              aria-label="שלח"
              disabled={!input.trim() || isLoading}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 transition"
            >
              <Send size={20} />
            </button>
          </div>
          {voiceNote && !isListening && (
            <div className="text-xs text-slate-600 text-center">{voiceNote}</div>
          )}
          {isListening && (
            <div className="text-xs text-slate-600 text-center">
              מקשיב... דברו בעברית, וההודעה תישלח כשתסיימו
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
