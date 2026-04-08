import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { Users, Mail } from 'lucide-react';

const ROLE_LABELS: Record<string, string> = {
  owner: 'Owner',
  admin: 'Admin',
  agent: 'Agent',
  analyst: 'Analyst',
};

const ROLE_COLORS: Record<string, string> = {
  owner: 'bg-purple-100 text-purple-700',
  admin: 'bg-blue-100 text-blue-700',
  agent: 'bg-green-100 text-green-700',
  analyst: 'bg-gray-100 text-gray-600',
};

export default function TeamPage() {
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('agent');

  // Placeholder — team management API to be wired up
  const members = [
    { id: '1', name: 'Ram Sharma', email: 'ram@sharma-plumbing.com', role: 'owner' },
  ];

  return (
    <div className="p-6 max-w-2xl">
      <h1 className="text-lg font-semibold mb-6">Team Members</h1>

      {/* Members list */}
      <div className="border rounded-lg bg-white divide-y mb-6">
        {members.map((m) => (
          <div key={m.id} className="flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-full bg-primary/15 flex items-center justify-center text-primary font-medium text-sm">
                {m.name[0]?.toUpperCase()}
              </div>
              <div>
                <p className="text-sm font-medium">{m.name}</p>
                <p className="text-xs text-muted-foreground">{m.email}</p>
              </div>
            </div>
            <span className={`text-xs px-2 py-1 rounded-full font-medium ${ROLE_COLORS[m.role] ?? 'bg-gray-100 text-gray-600'}`}>
              {ROLE_LABELS[m.role] ?? m.role}
            </span>
          </div>
        ))}
      </div>

      {/* Invite form */}
      <div className="border rounded-lg p-4 bg-white">
        <h2 className="font-medium mb-4">Invite Member</h2>
        <div className="flex gap-2">
          <input
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            placeholder="colleague@example.com"
            type="email"
            className="flex-1 px-3 py-2 border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
          <select
            value={inviteRole}
            onChange={(e) => setInviteRole(e.target.value)}
            className="px-3 py-2 border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 bg-white"
          >
            <option value="admin">Admin</option>
            <option value="agent">Agent</option>
            <option value="analyst">Analyst</option>
          </select>
          <button
            disabled={!inviteEmail}
            className="bg-primary text-primary-foreground px-4 py-2 rounded-md text-sm font-medium hover:bg-primary/90 disabled:opacity-50 transition-colors flex items-center gap-2"
          >
            <Mail className="h-4 w-4" />
            Invite
          </button>
        </div>
        <p className="text-xs text-muted-foreground mt-2">
          Roles: Owner &gt; Admin &gt; Agent &gt; Analyst. Coming in Phase 2: full RBAC enforcement.
        </p>
      </div>
    </div>
  );
}
