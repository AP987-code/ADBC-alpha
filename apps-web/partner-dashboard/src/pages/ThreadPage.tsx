import { useState, useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Send, ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { getSocket } from '../lib/socket';
import { useAuth } from '../hooks/use-auth';
import { formatRelativeTime, cn } from '../lib/utils';
import type { Message } from '@aggregator/types';

export default function ThreadPage() {
  const { threadId } = useParams<{ threadId: string }>();
  const { user } = useAuth();
  const [newMessage, setNewMessage] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const bottomRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();

  const { data: thread } = useQuery({
    queryKey: ['thread', threadId],
    queryFn: () => api.get<{ id: string; title: string; status: string; type: string }>(`/threads`),
    enabled: !!threadId,
  });

  const { data: messagesData } = useQuery({
    queryKey: ['messages', threadId],
    queryFn: () =>
      api.get<{ data: Message[] }>(`/threads/${threadId}/messages`),
    enabled: !!threadId,
  });

  useEffect(() => {
    if (messagesData?.data) {
      setMessages(messagesData.data);
    }
  }, [messagesData]);

  // Socket.io real-time
  useEffect(() => {
    if (!threadId) return;
    const socket = getSocket();
    socket.emit('thread:join', { thread_id: threadId });

    socket.on('message:new', (msg: Message) => {
      setMessages((prev) => [...prev, msg]);
    });

    return () => {
      socket.off('message:new');
    };
  }, [threadId]);

  // Auto-scroll
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMutation = useMutation({
    mutationFn: (text: string) =>
      new Promise<void>((resolve, reject) => {
        const socket = getSocket();
        socket.emit(
          'message:send',
          { thread_id: threadId, type: 'text', content: { text } },
          (ack: { message_id: string }) => {
            if (ack?.message_id) resolve();
            else reject(new Error('Send failed'));
          },
        );
      }),
    onSuccess: () => setNewMessage(''),
  });

  function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!newMessage.trim()) return;
    sendMutation.mutate(newMessage.trim());
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="px-4 py-3 border-b bg-white flex items-center gap-3">
        <Link to="/inbox" className="p-1.5 rounded hover:bg-muted transition-colors">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div>
          <p className="font-medium text-sm">Thread</p>
          <p className="text-xs text-muted-foreground capitalize">{threadId?.slice(0, 8)}</p>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.map((msg) => {
          const isMe = msg.sender_id === user?.id || msg.sender_role === 'partner';
          return (
            <div key={msg.id} className={cn('flex', isMe ? 'justify-end' : 'justify-start')}>
              <div
                className={cn(
                  'max-w-[70%] rounded-2xl px-4 py-2 text-sm',
                  isMe
                    ? 'bg-primary text-primary-foreground rounded-br-sm'
                    : 'bg-muted rounded-bl-sm',
                  msg.type === 'status_update' && 'bg-muted/60 text-muted-foreground italic text-center max-w-xs mx-auto',
                )}
              >
                {msg.type === 'text' && (
                  <p>{(msg.content as { text: string }).text}</p>
                )}
                {msg.type === 'status_update' && (
                  <p className="text-xs">
                    Status: {(msg.content as { new_status: string }).new_status}
                  </p>
                )}
                <p className={cn('text-xs mt-1', isMe ? 'text-primary-foreground/60' : 'text-muted-foreground')}>
                  {formatRelativeTime(msg.created_at)}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <form onSubmit={handleSend} className="p-4 border-t bg-white flex gap-2">
        <input
          value={newMessage}
          onChange={(e) => setNewMessage(e.target.value)}
          placeholder="Type a message..."
          className="flex-1 px-4 py-2 border rounded-full text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
        />
        <button
          type="submit"
          disabled={!newMessage.trim() || sendMutation.isPending}
          className="p-2 bg-primary text-primary-foreground rounded-full hover:bg-primary/90 disabled:opacity-50 transition-colors"
        >
          <Send className="h-5 w-5" />
        </button>
      </form>
    </div>
  );
}
