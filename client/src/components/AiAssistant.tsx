import React, { useState, useRef, useEffect } from 'react';
import {
  Send, Bot, User, AlertTriangle, HelpCircle, Plus, MessageSquare, Trash2, Loader2, Database, X
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { api } from '../utils/api';
import type { AiConversationSummary, AiHealthDataCategory } from '../utils/api';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

interface AiAssistantProps {
  showToast: (message: string, type?: 'success' | 'danger' | 'warning' | 'info') => void;
}

const healthDataOptions: Array<{
  value: AiHealthDataCategory;
  label: string;
  description: string;
}> = [
  { value: 'bp', label: 'Vitals', description: 'All-time summary and up to 7 recent readings' },
  { value: 'glucose', label: 'Glucose', description: 'All-time summary and up to 7 recent readings' },
  { value: 'weight', label: 'Weight', description: 'All-time summary and up to 7 recent readings' },
  { value: 'medications', label: 'Medications', description: 'Your current medication list' },
  { value: 'reports', label: 'Reports', description: '3 latest reports, up to 200 characters each' },
  { value: 'profile', label: 'Profile', description: 'Name, age, gender, blood group, and height' }
];

const welcomeMessage: Message = {
  role: 'assistant',
  content: 'Hi! Ask me a health question. Select health data below if you want me to use it.'
};

export const AiAssistant: React.FC<AiAssistantProps> = ({ showToast }) => {
  const [messages, setMessages] = useState<Message[]>([welcomeMessage]);
  const [conversations, setConversations] = useState<AiConversationSummary[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const [selectedDataCategories, setSelectedDataCategories] = useState<AiHealthDataCategory[]>([]);
  const [dataSelectorOpen, setDataSelectorOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [openingConversation, setOpeningConversation] = useState(false);
  const [deletingConversationId, setDeletingConversationId] = useState<string | null>(null);
  const [apiKeyError, setApiKeyError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const mobileHistoryToggleRef = useRef<HTMLButtonElement>(null);
  const mobileHistoryCloseRef = useRef<HTMLButtonElement>(null);
  const hasOpenedMobileHistory = useRef(false);

  const suggestionPrompts = [
    'Analyze my blood pressure trend',
    'Review my medication schedules',
    'Summarize my recent report findings',
    'How can I improve my blood oxygen?'
  ];

  useEffect(() => {
    let cancelled = false;
    api.getAiConversations()
      .then(items => {
        if (!cancelled) setConversations(items);
      })
      .catch(err => {
        if (!cancelled) {
          showToast(err instanceof Error ? err.message : 'Failed to load chat history.', 'danger');
        }
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [showToast]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  useEffect(() => {
    if (mobileHistoryOpen) {
      hasOpenedMobileHistory.current = true;
      mobileHistoryCloseRef.current?.focus();
    } else if (hasOpenedMobileHistory.current) {
      hasOpenedMobileHistory.current = false;
      mobileHistoryToggleRef.current?.focus();
    }
  }, [mobileHistoryOpen]);

  const handleNewChat = () => {
    if (loading || openingConversation) return;
    setMobileHistoryOpen(false);
    setDataSelectorOpen(false);
    setActiveConversationId(null);
    setMessages([welcomeMessage]);
    setInput('');
    setSelectedDataCategories([]);
    setApiKeyError(null);
  };

  const handleOpenConversation = async (id: string) => {
    if (id === activeConversationId) {
      setMobileHistoryOpen(false);
      return;
    }
    if (loading || openingConversation) return;
    setOpeningConversation(true);
    try {
      const conversation = await api.getAiConversation(id);
      setActiveConversationId(conversation.id);
      setMessages(conversation.messages);
      setSelectedDataCategories([]);
      setDataSelectorOpen(false);
      setApiKeyError(null);
      setMobileHistoryOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to open this conversation.', 'danger');
    } finally {
      setOpeningConversation(false);
    }
  };

  const handleDeleteConversation = async (conversation: AiConversationSummary) => {
    if (loading || openingConversation || deletingConversationId) return;
    if (!window.confirm(`Delete "${conversation.title}"? This cannot be undone.`)) return;

    setDeletingConversationId(conversation.id);
    try {
      await api.deleteAiConversation(conversation.id);
      setConversations(previous => previous.filter(item => item.id !== conversation.id));
      if (activeConversationId === conversation.id) handleNewChat();
      showToast('Conversation deleted.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete this conversation.', 'danger');
    } finally {
      setDeletingConversationId(null);
    }
  };

  const handleSend = async (textToSend: string) => {
    if (!textToSend.trim() || loading || openingConversation) return;

    const userMessage: Message = { role: 'user', content: textToSend.trim() };
    const conversationMessages = [...messages, userMessage];
    const categoriesForMessage = selectedDataCategories;
    setMessages(conversationMessages);
    setInput('');
    setLoading(true);
    setApiKeyError(null);

    try {
      const res = await api.sendAiMessage(
        conversationMessages,
        activeConversationId || undefined,
        categoriesForMessage
      );
      setMessages(previous => [...previous, {
        role: 'assistant',
        content: res.reply.content
      }]);
      setActiveConversationId(res.conversation.id);
      setSelectedDataCategories([]);
      setConversations(previous => [
        res.conversation,
        ...previous.filter(item => item.id !== res.conversation.id)
      ]);
    } catch (err) {
      console.error(err);
      const errorMsg = err instanceof Error ? err.message : '';

      if (errorMsg.includes('Groq API Key is not configured')) {
        setApiKeyError('Groq API Key is missing on the server. Please define the GROQ_API_KEY environment variable.');
        showToast('Groq API Key is not configured on the server.', 'danger');
      } else {
        showToast('Failed to get response from AI Assistant.', 'danger');
        setMessages(previous => [...previous, {
          role: 'assistant',
          content: "I'm sorry, I encountered an issue communicating with the AI server."
        }]);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="ai-assistant-page">
      <header
        className="content-header ai-assistant-page-header"
        aria-hidden={mobileHistoryOpen || undefined}
        inert={mobileHistoryOpen}
      >
        <div className="header-titles">
          <h1 id="view-title">AI Health Assistant</h1>
          <p className="text-secondary text-sm">Ask questions about the health details you choose to share.</p>
        </div>
        <button
          ref={mobileHistoryToggleRef}
          type="button"
          className="btn btn-outline ai-mobile-history-toggle"
          onClick={() => setMobileHistoryOpen(true)}
          aria-controls="ai-chat-history"
          aria-expanded={mobileHistoryOpen}
        >
          <MessageSquare size={16} />
          <span>Chats</span>
        </button>
      </header>

      <div className={`ai-assistant-layout ${mobileHistoryOpen ? 'mobile-history-open' : ''}`}>
      {mobileHistoryOpen && (
        <button
          type="button"
          className="ai-history-backdrop"
          aria-label="Close chat history"
          onClick={() => setMobileHistoryOpen(false)}
        />
      )}
      <aside
        id="ai-chat-history"
        className="ai-history-sidebar"
        aria-label="Chat history"
        role={mobileHistoryOpen ? 'dialog' : undefined}
        aria-modal={mobileHistoryOpen || undefined}
        onKeyDown={event => {
          if (event.key === 'Escape') setMobileHistoryOpen(false);
        }}
      >
        <div className="ai-history-header">
          <div className="ai-history-heading">
            <span>Recent chats</span>
            <button
              ref={mobileHistoryCloseRef}
              type="button"
              className="ai-history-back"
              aria-label="Close chat history"
              onClick={() => setMobileHistoryOpen(false)}
            >
              <X size={17} />
            </button>
          </div>
          <button
            type="button"
            className="ai-new-chat-btn"
            onClick={handleNewChat}
            disabled={loading || openingConversation}
          >
            <Plus size={16} />
            <span>New chat</span>
          </button>
        </div>

        <div className="ai-history-list">
          {historyLoading ? (
            <div className="ai-history-empty"><Loader2 size={16} className="animate-spin" /> Loading chats</div>
          ) : conversations.length === 0 ? (
            <p className="ai-history-empty">Your saved conversations will appear here.</p>
          ) : conversations.map(conversation => (
            <div
              key={conversation.id}
              className={`ai-history-item ${activeConversationId === conversation.id ? 'active' : ''}`}
            >
              <button
                type="button"
                className="ai-history-select"
                onClick={() => handleOpenConversation(conversation.id)}
                disabled={loading || openingConversation}
                aria-current={activeConversationId === conversation.id ? 'page' : undefined}
                title={conversation.title}
              >
                <MessageSquare size={15} />
                <span>{conversation.title}</span>
              </button>
              <button
                type="button"
                className="ai-history-delete"
                onClick={() => handleDeleteConversation(conversation)}
                disabled={loading || openingConversation || deletingConversationId !== null}
                aria-label={`Delete ${conversation.title}`}
                title="Delete conversation"
              >
                {deletingConversationId === conversation.id
                  ? <Loader2 size={14} className="animate-spin" />
                  : <Trash2 size={14} />}
              </button>
            </div>
          ))}
        </div>
      </aside>

      <div
        className="ai-assistant-container"
        aria-hidden={mobileHistoryOpen || undefined}
        inert={mobileHistoryOpen}
      >
        {apiKeyError && (
          <div className="ai-warning-banner">
            <AlertTriangle className="text-danger flex-shrink-0" size={18} />
            <div>
              <h4 className="ai-warning-title">Server Configuration Required</h4>
              <p className="ai-warning-desc">
                {apiKeyError} Add <code>GROQ_API_KEY=your_api_key</code> to the server&apos;s <code>.env</code> file, then restart the backend server.
              </p>
            </div>
          </div>
        )}

        <div className="ai-chat-messages">
          {openingConversation ? (
            <div className="ai-history-opening"><Loader2 size={20} className="animate-spin" /> Loading conversation...</div>
          ) : messages.map((msg, index) => (
            <div
              key={index}
              className={`ai-message-row ${msg.role === 'user' ? 'user' : 'bot'}`}
            >
              <div className={`ai-avatar ${msg.role === 'user' ? 'user' : 'bot'}`}>
                {msg.role === 'user' ? <User size={15} /> : <Bot size={15} />}
              </div>

              <div className="ai-bubble">
                {msg.role === 'user' ? (
                  <p className="m-0" style={{ whiteSpace: 'pre-wrap' }}>{msg.content}</p>
                ) : (
                  <div className="ai-markdown">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                  </div>
                )}
              </div>
            </div>
          ))}

          {loading && (
            <div className="ai-message-row bot">
              <div className="ai-avatar bot">
                <Bot size={15} />
              </div>
              <div className="ai-bubble">
                <div className="ai-thinking-bubble">
                  <span className="ai-dot"></span>
                  <span className="ai-dot"></span>
                  <span className="ai-dot"></span>
                </div>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {messages.length === 1 && !loading && !openingConversation && (
          <div className="ai-suggestions">
            <span className="ai-suggestions-title font-medium">
              <HelpCircle size={12} /> Suggested Questions:
            </span>
            <div className="ai-suggestions-list">
              {suggestionPrompts.map(prompt => (
                <button
                  key={prompt}
                  className="ai-suggestion-btn"
                  onClick={() => handleSend(prompt)}
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="ai-data-controls">
          <details open={dataSelectorOpen}>
            <summary onClick={event => {
              event.preventDefault();
              setDataSelectorOpen(open => !open);
            }}>
              <Database size={15} />
              <span>
                Health data: {selectedDataCategories.length === 0
                  ? 'none selected'
                  : healthDataOptions
                    .filter(option => selectedDataCategories.includes(option.value))
                    .map(option => option.label)
                    .join(', ')}
              </span>
            </summary>
            <div className="ai-data-options">
              <div className="ai-data-options-header">
                <strong>Select health data</strong>
                <button
                  type="button"
                  className="ai-data-close"
                  aria-label="Close health data selector"
                  title="Close health data selector"
                  onClick={() => setDataSelectorOpen(false)}
                >
                  <X size={16} />
                </button>
              </div>
              <p className="ai-data-disclosure">
                These selections apply to your next message only. Your message and recent chat context are sent to the AI service either way.
                {selectedDataCategories.some(category => ['bp', 'glucose', 'weight', 'reports'].includes(category)) &&
                  ' Up to 3 related log excerpts (about 1,800 characters total) from selected record types may also be included.'}
              </p>
              <div className="ai-data-option-grid">
                {healthDataOptions.map(option => (
                  <label key={option.value} className="ai-data-option">
                    <input
                      type="checkbox"
                      checked={selectedDataCategories.includes(option.value)}
                      disabled={loading || openingConversation}
                      onChange={() => {
                        setSelectedDataCategories(previous => previous.includes(option.value)
                          ? previous.filter(category => category !== option.value)
                          : [...previous, option.value]);
                      }}
                    />
                    <span>
                      <strong>{option.label}</strong>
                      <small>{option.description}</small>
                    </span>
                  </label>
                ))}
              </div>
            </div>
          </details>
        </div>

        <form
          onSubmit={event => {
            event.preventDefault();
            handleSend(input);
          }}
          className="ai-input-form"
        >
          <input
            type="text"
            value={input}
            onChange={event => setInput(event.target.value)}
            placeholder="Ask a health question..."
            className="ai-input-field"
            disabled={loading || openingConversation}
          />
          <button
            type="submit"
            className="ai-send-btn"
            disabled={loading || openingConversation || !input.trim()}
            aria-label="Send message"
          >
            <Send size={16} />
          </button>
        </form>
      </div>
      </div>
    </div>
  );
};
