import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Search, Filter } from 'lucide-react';
import { api } from '../lib/api.ts';
import { formatRelativeTime, cn } from '../lib/utils.ts';
import type { Thread } from '@aggregator/types';

const STATUS_LABELS: Record<string, string> = {
  open: 'Open',
  responded: 'Responded',
  pending: 'Pending',
  confirmed: 'Confirmed',
  in_progress: 'In Progress',
  completed: 'Completed',
  closed: 'Closed',
};

const STATUS_COLORS: Record<string, string> = {
  open: 'bg-blue-100 text-blue-700',
  responded: 'bg-purple-100 text-purple-700',
  pending: 'bg-yellow-100 text-yellow-700',
  confirmed: 'bg-green-100 text-green-700',
  in_progress: 'bg-orange-100 text-orange-700',
  completed: 'bg-gray-100 text-gray-600',
  closed: 'bg-gray-100 text-gray-500',
};

export default function InboxPage() {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');

  const { data, isLoading } = useQuery({
    queryKey: ['threads', statusFilter],
    queryFn: () =>
      api.get<{ data: Thread[]; pagination: { total: number } }>(
        `/threads${statusFilter ? `?status=${statusFilter}` : ''}`,
      ),
  });

  const threads = data?.data ?? [];
  const filtered = threads.filter(
    (t) =>
      !search ||
      t.title?.toLowerCase().includes(search.toLowerCase()) ||
      t.id.includes(search),
  );

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="px-6 py-4 border-b bg-white">
        <div className="flex items-center justify-between mb-3">
          <h1 className="text-lg font-semibold">Inbox</h1>
          <span className="text-sm text-muted-foreground">{data?.pagination.total ?? 0} conversations</span>
        </div>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search conversations..."
              className="w-full pl-9 pr-3 py-2 text-sm border rounded-md focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-sm border rounded-md focus:outline-none focus:ring-2 focus:ring-primary/40 bg-white"
          >
            <option value="">All statuses</option>
            {Object.entries(STATUS_LABELS).map(([val, label]) => (
              <option key={val} value={val}>{label}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Thread list */}
      <div className="flex-1 overflow-y-auto divide-y">
        {isLoading ? (
          <div className="p-8 text-center text-muted-foreground">Loading...</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground">No conversations found</div>
        ) : (
          filtered.map((thread) => (
            <Link
              key={thread.id}
              to={`/inbox/${thread.id}`}
              className="flex items-start gap-3 px-6 py-4 hover:bg-muted/40 transition-colors"
            >
              <div className="h-9 w-9 rounded-full bg-primary/15 flex items-center justify-center text-primary font-semibold text-sm flex-shrink-0 mt-0.5">
                {thread.type[0]?.toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-medium text-sm truncate">{thread.title ?? `Thread ${thread.id.slice(0, 8)}`}</p>
                  <span className="text-xs text-muted-foreground flex-shrink-0">
                    {thread.last_message_at ? formatRelativeTime(thread.last_message_at) : ''}
                  </span>
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <span className={cn('text-xs px-2 py-0.5 rounded-full font-medium', STATUS_COLORS[thread.status] ?? 'bg-gray-100 text-gray-600')}>
                    {STATUS_LABELS[thread.status] ?? thread.status}
                  </span>
                  <span className="text-xs text-muted-foreground capitalize">{thread.type}</span>
                </div>
              </div>
            </Link>
          ))
        )}
      </div>
    </div>
  );
}
