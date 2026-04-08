import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api.ts';

export default function ServiceProfilePage() {
  const queryClient = useQueryClient();
  const { data: services } = useQuery({
    queryKey: ['my-services'],
    queryFn: () => api.get<{ data: Array<{ id: string; name: string; description: string; category: string; is_active: boolean }> }>('/registry/services'),
  });

  const [form, setForm] = useState({ name: '', description: '', category: 'home_services' });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const createMutation = useMutation({
    mutationFn: () =>
      api.post('/registry/services', {
        ...form,
        schema: { fields: [] },
      }),
    onSuccess: () => {
      setMessage('Service created!');
      void queryClient.invalidateQueries({ queryKey: ['my-services'] });
    },
    onError: () => setMessage('Failed to create service'),
  });

  return (
    <div className="p-6 max-w-2xl">
      <h1 className="text-lg font-semibold mb-6">Service Profile</h1>

      {/* Existing services */}
      {services?.data && services.data.length > 0 && (
        <div className="mb-6 space-y-3">
          {services.data.map((s) => (
            <div key={s.id} className="border rounded-lg p-4 bg-white">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">{s.name}</p>
                  <p className="text-sm text-muted-foreground">{s.description}</p>
                  <p className="text-xs text-muted-foreground mt-1 capitalize">{s.category.replace('_', ' ')}</p>
                </div>
                <span className={`text-xs px-2 py-1 rounded-full ${s.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                  {s.is_active ? 'Active' : 'Inactive'}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create new service */}
      <div className="border rounded-lg p-4 bg-white">
        <h2 className="font-medium mb-4">Add New Service</h2>
        <div className="space-y-3">
          <div>
            <label className="block text-sm font-medium mb-1">Service Name</label>
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-3 py-2 border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
              placeholder="e.g. Home Plumbing Repair"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Description</label>
            <textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              rows={3}
              className="w-full px-3 py-2 border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 resize-none"
              placeholder="Describe your service..."
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Category</label>
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="w-full px-3 py-2 border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 bg-white"
            >
              <option value="home_services">Home Services</option>
              <option value="tutoring">Tutoring</option>
              <option value="healthcare">Healthcare</option>
              <option value="legal">Legal</option>
              <option value="finance">Finance</option>
              <option value="beauty">Beauty</option>
              <option value="fitness">Fitness</option>
              <option value="food">Food</option>
              <option value="tech_support">Tech Support</option>
              <option value="other">Other</option>
            </select>
          </div>

          {message && (
            <p className="text-sm text-primary">{message}</p>
          )}

          <button
            onClick={() => createMutation.mutate()}
            disabled={!form.name || !form.description || createMutation.isPending}
            className="bg-primary text-primary-foreground px-4 py-2 rounded-md text-sm font-medium hover:bg-primary/90 disabled:opacity-50 transition-colors"
          >
            {createMutation.isPending ? 'Creating...' : 'Create Service'}
          </button>
        </div>
      </div>
    </div>
  );
}
